import { eq, inArray } from "drizzle-orm";
import * as z from "zod/v4";
import { db, schema } from "@/lib/db";
import { invalidateGraph } from "@/lib/graphs";
import { pruneInvalidEdges, topoSort, validateGraph } from "@/lib/scan-engine/graph";
import type { SkillGraph, SkillNode } from "@/lib/scan-engine/types";
import { ContentUnavailable, cosine, embed, nodeText, structured } from "./client";
import {
  GeneratedNodeSchema,
  MAX_SYNTHESISED_NODES,
  MIN_SYNTHESISED_NODES,
} from "./schemas";

/**
 * Growing the graph.
 *
 * This is what turns a demo with five buttons into something a student can actually use.
 * A question about a skill no graph covers extends one upward; a question about a subject
 * none covers builds a new one from fundamentals. Either way the result is written to the
 * database, so the first person to ask about photosynthesis waits, and everyone after them
 * does not.
 *
 * Generated graphs are never trusted. Three guards run on every one, and each catches a
 * failure that would otherwise corrupt the diagnosis rather than merely look untidy:
 *
 *   cycles              a prerequisite relation cannot contain one, and the engine cannot
 *                       topologically sort a graph that does
 *   grade inversions    a prerequisite taught after the thing it supports inverts the
 *                       direction of the search
 *   near-duplicates     "basic fractions" and "fraction concepts" as two nodes split the
 *                       posterior between them and neither ever wins
 */

const SYSTEM = `You map the prerequisite structure underneath a school skill.

A prerequisite is load-bearing: if a student does not hold it, they cannot reliably perform
the thing above it, no matter how well that thing was taught. "Helpful background" is not a
prerequisite. Be strict — a graph where everything depends on everything is useless.

Rules:

1. REACH THE FLOOR. Keep going down until you hit ideas taught in primary school. The whole
   point is to find gaps that formed years ago, so a graph that stops at grade 9 cannot find
   anything.
2. GRADES MUST DESCEND. A prerequisite is always taught in the same year or earlier than
   what it supports. Never later.
3. ONE IDEA PER NODE. If the statement needs the word "and", it is two nodes.
4. NO NEAR-DUPLICATES. Do not emit two nodes that a student would fail or pass together.
5. MISCONCEPTIONS ARE SPECIFIC. Each is a coherent wrong belief that produces predictable
   wrong answers — a rule that works for a while and then silently stops. Not "finds it
   confusing". Exactly three per node, each producing a DIFFERENT wrong answer.
6. FRAGILITY IS ABOUT SILENCE. Rate 1–5 by how often this concept turns out to be the real
   gap under a later failure. The worst are quietly mis-learned early, keep working for
   years, and break somewhere that looks unrelated. A concept that fails loudly and
   immediately is low, however hard it is.

Reply only with the requested JSON.`;

const SynthSchema = z.object({
  subjectLabel: z.string().describe("Short human name for the subject, e.g. 'Chemistry'"),
  nodes: z.array(GeneratedNodeSchema),
});

export type SynthesisResult = {
  graph: SkillGraph;
  targetId: string;
  added: number;
  reused: number;
};

/**
 * Build or extend the graph beneath a target skill.
 *
 * Passing an existing graph switches this from "build a subject" to "extend one": the
 * model is told which concepts already exist and instructed to connect down into them
 * rather than restating them, so the two modes are the same call with different context.
 */
export async function synthesizeInto(args: {
  subject: string;
  subjectLabel?: string;
  /** The skill the student failed, in their words. */
  targetSkill: string;
  /** Present when extending; absent when building a subject from nothing. */
  existing?: SkillGraph;
  learnerGrade?: number;
}): Promise<SynthesisResult> {
  const { subject, targetSkill, existing, learnerGrade = 12 } = args;

  const anchors = existing
    ? Object.values(existing.nodes)
        .sort((a, b) => b.typicalGrade - a.typicalGrade)
        .slice(0, 60)
        .map((n) => `  ${n.id} (grade ${n.typicalGrade}): ${n.statement}`)
        .join("\n")
    : "";

  const brief = existing
    ? `EXTEND AN EXISTING GRAPH

TARGET SKILL — the student failed this:
  "${targetSkill}"

CONCEPTS THAT ALREADY EXIST. Connect down into these by id rather than restating them.
Only emit nodes that are genuinely missing:
${anchors}

Emit the target skill as a node, plus every missing concept between it and the existing
ones. In \`prereqs\`, use the existing ids above wherever one fits. Do not re-emit a concept
that is already listed.`
    : `BUILD A NEW SUBJECT GRAPH

TARGET SKILL — the student failed this:
  "${targetSkill}"

There is no existing graph for this subject. Emit the target skill and the full prerequisite
structure beneath it, all the way down to primary-school ideas. Roughly 20 to 35 nodes.`;

  const result = await structured({
    system: SYSTEM,
    user: `${brief}

The student is around grade ${learnerGrade}. Ids are kebab-case and unique.`,
    schema: SynthSchema,
    // Extending is a small task — add a handful of nodes that connect into what is already
    // there — and measured against the reasoning model it produced the same three nodes,
    // the same anchoring and the same valid topology in 6 seconds rather than 58. Building
    // a subject from nothing is a different job and keeps the deeper model.
    effort: existing ? "low" : "high",
    kind: existing ? "graph-extend" : "graph-build",
  });

  // Size is checked here rather than in the schema — see the note in schemas.ts. A graph
  // of three nodes cannot reach back far enough to find anything, which is the entire
  // point, so too few is a failure rather than something to work with.
  const floor = existing ? 1 : MIN_SYNTHESISED_NODES;
  if (result.nodes.length < floor) {
    throw new ContentUnavailable(
      `synthesis returned ${result.nodes.length} nodes for ${subject}, needed at least ${floor}`,
    );
  }

  const nodes = result.nodes.slice(0, MAX_SYNTHESISED_NODES);

  return commit({
    subject,
    subjectLabel: args.subjectLabel ?? result.subjectLabel,
    existing,
    generated: nodes,
    targetSkill,
  });
}

type Generated = z.infer<typeof GeneratedNodeSchema>;

async function commit(args: {
  subject: string;
  subjectLabel: string;
  existing?: SkillGraph;
  generated: Generated[];
  targetSkill: string;
}): Promise<SynthesisResult> {
  const { subject, subjectLabel, existing, generated } = args;

  const existingNodes = existing ? { ...existing.nodes } : {};
  const merged: Record<string, SkillNode> = { ...existingNodes };
  const prereqs: Record<string, string[]> = existing ? { ...existing.prereqs } : {};

  // ── Guard 3: near-duplicate merge ─────────────────────────────────────
  const aliases = await resolveDuplicates(subject, generated, Object.keys(existingNodes));

  let added = 0;
  let reused = 0;

  for (const node of generated) {
    const canonical = aliases.get(node.id);
    if (canonical) {
      reused++;
      continue;
    }
    merged[node.id] = {
      id: node.id,
      label: node.label,
      statement: node.statement,
      typicalGrade: node.typicalGrade,
      fragility: 3,
      misconceptions: node.misconceptions,
    };
    added++;
  }

  for (const node of generated) {
    const id = aliases.get(node.id) ?? node.id;
    const resolved = node.prereqs
      .map((p) => aliases.get(p) ?? p)
      .filter((p) => p !== id && p in merged);
    prereqs[id] = [...new Set([...(prereqs[id] ?? []), ...resolved])];
  }

  const targetId = aliases.get(generated.at(-1)!.id) ?? pickTarget(generated, aliases, merged);

  // ── Guards 1 and 2 ────────────────────────────────────────────────────
  let graph: SkillGraph = pruneInvalidEdges({ subject, targetId, nodes: merged, prereqs });

  if (topoSort(graph) === null) {
    // Not repairable by pruning: drop the generated edges that close a cycle by keeping
    // only those that also descend in grade, then re-check.
    graph = pruneInvalidEdges({ ...graph, prereqs: strictlyDescending(graph) });
    if (topoSort(graph) === null) {
      throw new ContentUnavailable(`synthesised graph for ${subject} contains a cycle`);
    }
  }

  const issues = validateGraph(graph);
  if (issues.some((i) => i.kind === "cycle" || i.kind === "missing-target")) {
    throw new ContentUnavailable(`synthesised graph for ${subject} failed validation`);
  }

  await persist(subject, subjectLabel, graph, Object.keys(existingNodes));
  invalidateGraph(subject);

  return { graph, targetId: graph.targetId, added, reused };
}

/** The highest-grade generated node that survived, which is the skill they failed. */
function pickTarget(
  generated: Generated[],
  aliases: Map<string, string>,
  merged: Record<string, SkillNode>,
): string {
  const candidates = generated
    .map((n) => aliases.get(n.id) ?? n.id)
    .filter((id) => id in merged);
  return candidates.reduce((best, id) =>
    (merged[id]!.typicalGrade > (merged[best]?.typicalGrade ?? -1) ? id : best),
  );
}

function strictlyDescending(graph: SkillGraph): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [v, list] of Object.entries(graph.prereqs)) {
    out[v] = list.filter((u) => (graph.nodes[u]?.typicalGrade ?? 99) < (graph.nodes[v]?.typicalGrade ?? 0));
  }
  return out;
}

/**
 * Map generated ids onto existing ones where they mean the same thing.
 *
 * Cosine over statement embeddings at 0.92. Models reliably emit "basic fractions" and
 * "fraction concepts" as separate nodes, and two nodes a student would fail or pass
 * together split the posterior between them so neither ever crosses the confidence
 * threshold — the scan then burns its whole budget without ever concluding.
 */
async function resolveDuplicates(
  subject: string,
  generated: Generated[],
  existingIds: string[],
): Promise<Map<string, string>> {
  const aliases = new Map<string, string>();
  if (generated.length === 0) return aliases;

  let stored: { id: string; embedding: number[] | null; label: string; statement: string }[] = [];
  if (existingIds.length > 0) {
    stored = await db
      .select({
        id: schema.skillNodes.id,
        embedding: schema.skillNodes.embedding,
        label: schema.skillNodes.label,
        statement: schema.skillNodes.statement,
      })
      .from(schema.skillNodes)
      .where(eq(schema.skillNodes.subjectId, subject));
  }

  let vectors: number[][];
  try {
    vectors = await Promise.all(generated.map((n) => embed(nodeText(n))));
  } catch {
    // Embeddings unavailable: fall back to exact-id collision only. A missed merge costs
    // accuracy; a failed scan costs the user everything.
    for (const node of generated) {
      if (existingIds.includes(node.id)) aliases.set(node.id, node.id);
    }
    return aliases;
  }

  const known = await withEmbeddings(stored);

  for (const [index, node] of generated.entries()) {
    if (existingIds.includes(node.id)) {
      aliases.set(node.id, node.id);
      continue;
    }
    const vector = vectors[index]!;
    let best: { id: string; score: number } | null = null;
    for (const candidate of known) {
      const score = cosine(vector, candidate.embedding);
      if (!best || score > best.score) best = { id: candidate.id, score };
    }
    if (best && best.score > 0.92) aliases.set(node.id, best.id);
    else known.push({ id: node.id, embedding: vector });
  }

  pendingVectors = new Map(generated.map((n, i) => [n.id, vectors[i]!]));
  return aliases;
}

/** Generated vectors, held between dedupe and persist so they are stored, not recomputed. */
let pendingVectors = new Map<string, number[]>();

async function withEmbeddings(
  stored: { id: string; embedding: number[] | null; label: string; statement: string }[],
): Promise<{ id: string; embedding: number[] }[]> {
  const out: { id: string; embedding: number[] }[] = [];
  const missing = stored.filter((s) => !s.embedding);

  for (const row of stored) {
    if (row.embedding) out.push({ id: row.id, embedding: row.embedding });
  }
  if (missing.length === 0) return out;

  // Backfill, so this cost is paid once per node rather than once per synthesis.
  const fresh = await Promise.all(
    missing.map(async (row) => ({ id: row.id, embedding: await embed(nodeText(row)) })),
  );
  await Promise.all(
    fresh.map((row) =>
      db
        .update(schema.skillNodes)
        .set({ embedding: row.embedding })
        .where(eq(schema.skillNodes.id, row.id)),
    ),
  );
  return [...out, ...fresh];
}

async function persist(
  subject: string,
  subjectLabel: string,
  graph: SkillGraph,
  existingIds: string[],
): Promise<void> {
  await db
    .insert(schema.subjects)
    .values({ id: subject, label: subjectLabel, seeded: false })
    .onConflictDoUpdate({ target: schema.subjects.id, set: { label: subjectLabel } });

  const fresh = Object.values(graph.nodes).filter((n) => !existingIds.includes(n.id));
  if (fresh.length > 0) {
    await db
      .insert(schema.skillNodes)
      .values(
        fresh.map((n) => ({
          id: n.id,
          subjectId: subject,
          label: n.label,
          statement: n.statement,
          typicalGrade: n.typicalGrade,
          fragility: n.fragility ?? 3,
          misconceptions: n.misconceptions,
          embedding: pendingVectors.get(n.id) ?? null,
        })),
      )
      .onConflictDoNothing();
  }

  const edges = Object.entries(graph.prereqs).flatMap(([nodeId, list]) =>
    list.map((prereqId) => ({ prereqId, nodeId })),
  );
  if (edges.length > 0) {
    await db.insert(schema.skillEdges).values(edges).onConflictDoNothing();
  }

  void inArray;
}
