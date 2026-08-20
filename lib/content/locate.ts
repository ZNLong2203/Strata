import { eq } from "drizzle-orm";
import * as z from "zod/v4";
import { db, schema } from "@/lib/db";
import { SUPPORTED_SUBJECTS, isSupported, loadGraph } from "@/lib/graphs";
import type { SkillGraph } from "@/lib/scan-engine/types";
import { cosine, embed, nodeText, structured } from "./client";
import { synthesizeInto } from "./graph-synth";

/**
 * Turn an arbitrary question into somewhere on a graph to start drilling.
 *
 * Three outcomes, and which one you get is the difference between this being a product and
 * a demo with five buttons:
 *
 *   matched    the skill is already on a graph. Two seconds, works offline.
 *   extended   the subject is covered but this skill is not. The graph grows upward to
 *              reach it, and is written back.
 *
 * Only the first is free, and only the first is ever on the demo path. Extension costs
 * about a minute — once, ever, for everyone. The second student to ask about double-angle
 * identities gets the first student's graph.
 *
 * Anything outside maths and computer science is turned away by name rather than answered
 * badly. See the note on SUPPORTED_SUBJECTS.
 */

export type Located = {
  subject: string;
  subjectLabel: string;
  targetNodeId: string;
  graph: SkillGraph;
  route: "matched" | "extended";
  /** How close the question sat to the node it was matched onto, when it was matched. */
  similarity?: number;
};

const ClassifySchema = z.object({
  subjectId: z
    .string()
    .describe("An id from the list, or a new kebab-case id if none of them fit"),
  subjectLabel: z.string().describe("Human name for that subject"),
  skill: z
    .string()
    .describe("The one skill this question tests, stated as a claim a student either holds or does not"),
  isSchoolwork: z
    .boolean()
    .describe("False if this is not a school or university question at all"),
});

const CLASSIFY_SYSTEM = `You read a question a student got wrong and name the single skill
it tests.

State the skill as a claim, the way a curriculum would: "integration by parts", "a fraction
is a division", "balancing a redox equation". Not "maths" and not "the student's working".

Pick one of the listed subject ids whenever the question plausibly belongs to it. Note that
mathematics runs from arithmetic through calculus, and computer science covers programming
of any kind. Only return a different id when the question genuinely belongs to neither.

Reply only with the requested JSON.`;

/**
 * Below this, the question is about something the graph does not yet cover.
 *
 * Tuned against real questions rather than picked. Too high and the graph grows duplicates
 * of nodes it already holds, which splits the posterior and makes the scan worse for
 * everyone afterwards; too low and a question about the chain rule starts drilling from
 * the product rule.
 */
const MATCH_THRESHOLD = 0.66;

export async function locateQuestion(args: {
  question: string;
  /** What the student answered, when we know it — sharpens the skill classification. */
  studentAnswer?: string;
  learnerGrade?: number;
}): Promise<Located> {
  const catalogue = Object.entries(SUPPORTED_SUBJECTS)
    .map(([id, label]) => `  ${id}: ${label}`)
    .join("\n");

  const classified = await structured({
    system: CLASSIFY_SYSTEM,
    user: `SUBJECTS STRATA COVERS
${catalogue}

QUESTION THE STUDENT GOT WRONG
${args.question}
${args.studentAnswer ? `\nTHEIR ANSWER\n${args.studentAnswer}` : ""}`,
    schema: ClassifySchema,
    kind: "classify",
  });

  if (!classified.isSchoolwork) {
    throw new NotSchoolwork(classified.skill);
  }

  if (!isSupported(classified.subjectId)) {
    throw new OutOfScope(classified.subjectLabel);
  }

  // ── Is the skill already on the graph? ────────────────────────────────
  const graph = await loadGraph(classified.subjectId);
  const match = await bestMatch(classified.skill, graph);

  if (match && match.score >= MATCH_THRESHOLD) {
    return {
      subject: classified.subjectId,
      subjectLabel: classified.subjectLabel,
      targetNodeId: match.id,
      graph: { ...graph, targetId: match.id },
      route: "matched",
      similarity: match.score,
    };
  }

  // ── Covered subject, uncovered skill: grow the graph upward ───────────
  const result = await synthesizeInto({
    subject: classified.subjectId,
    subjectLabel: SUPPORTED_SUBJECTS[classified.subjectId]!,
    targetSkill: classified.skill,
    existing: graph,
    learnerGrade: args.learnerGrade,
  });

  return {
    subject: classified.subjectId,
    subjectLabel: SUPPORTED_SUBJECTS[classified.subjectId]!,
    targetNodeId: result.targetId,
    graph: { ...result.graph, targetId: result.targetId },
    route: "extended",
  };
}

/**
 * Nearest node by statement embedding.
 *
 * Label similarity is not enough — "the quotient rule" and "the product rule" have nearly
 * identical labels and completely different statements, and matching a question onto the
 * wrong one of those starts the drill in the wrong place entirely.
 */
async function bestMatch(
  skill: string,
  graph: SkillGraph,
): Promise<{ id: string; score: number } | null> {
  let target: number[];
  try {
    target = await embed(skill);
  } catch {
    return null;
  }

  const rows = await db
    .select({ id: schema.skillNodes.id, embedding: schema.skillNodes.embedding })
    .from(schema.skillNodes);

  const stored = new Map(
    rows.filter((r) => r.embedding).map((r) => [r.id, r.embedding!] as const),
  );

  const nodes = Object.values(graph.nodes);
  const missing = nodes.filter((n) => !stored.has(n.id));

  // Backfill on first use rather than as a migration, so a seeded deployment does not need
  // an extra step before typed questions work.
  if (missing.length > 0) {
    const fresh = await Promise.all(
      missing.map(async (n) => ({ id: n.id, vector: await embed(nodeText(n)) })),
    );
    await Promise.all(
      fresh.map((f) =>
        db
          .update(schema.skillNodes)
          .set({ embedding: f.vector })
          .where(eq(schema.skillNodes.id, f.id)),
      ),
    );
    for (const f of fresh) stored.set(f.id, f.vector);
  }

  let best: { id: string; score: number } | null = null;
  for (const node of nodes) {
    const vector = stored.get(node.id);
    if (!vector) continue;
    const score = cosine(target, vector);
    if (!best || score > best.score) best = { id: node.id, score };
  }
  return best;
}

export class NotSchoolwork extends Error {
  constructor(readonly sawInstead: string) {
    super("that does not look like a question from schoolwork");
    this.name = "NotSchoolwork";
  }
}

/**
 * A real question, in a subject Strata does not cover. Named rather than shrugged at —
 * "Strata covers maths and computer science" is a useful answer; a generic failure is not.
 */
export class OutOfScope extends Error {
  constructor(readonly subjectLabel: string) {
    super(`Strata covers ${Object.values(SUPPORTED_SUBJECTS).join(" and ").toLowerCase()}`);
    this.name = "OutOfScope";
  }
}
