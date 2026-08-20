import { descendantsOf } from "./graph-utils";
import { ContentUnavailable, structured } from "./client";
import {
  GeneratedProbeSchema,
  GeneratedShortProbeSchema,
  type GeneratedProbe,
  type GeneratedShortProbe,
} from "./schemas";
import { normaliseProbe, validateProbe, type ProbeIssue } from "./validate";
import type { ProbeFormat, SkillGraph } from "@/lib/scan-engine/types";

/**
 * A probe must test exactly one node and nothing else.
 *
 * This is the constraint the whole diagnosis rests on. If a question about fractions also
 * requires algebra, a learner who is fine on fractions but shaky on algebra answers it
 * wrong, and the bisect walks off in the wrong direction — the failure looks like evidence
 * about the wrong node. Isolation is not a style preference here; it is what makes the
 * observation mean what the belief update assumes it means.
 */
const SYSTEM = `You write single-concept diagnostic probes for Strata, a tool that finds
the oldest broken idea underneath a question a student just failed.

You are not writing a test. You are writing a measurement of one specific idea.

Rules, in order of importance:

1. ISOLATE. The probe must be answerable by someone who holds the target concept and
   nothing above it. If solving it needs any banned concept, the probe is wrong — even if
   it is a good question.
2. DISTRACTORS ARE DIAGNOSES. Each wrong option must be the answer a student would give
   if they held one specific listed misconception, and must be tagged with that
   misconception's id. Never write filler options. Which wrong answer a student picks is
   the signal we act on.
3. TWENTY-FIVE SECONDS. No calculator, no multi-step arithmetic, no long reading.
4. SHOW THE THING YOU ARE ASKING ABOUT. If the question mentions a function, a loop, a
   variable, an expression or "the following code", put that code in the \`code\` field —
   short, runnable-looking, three to eight lines. Asking what a recursive function does
   without showing the function measures the student's imagination, not the concept, and
   two students will picture two different functions.

   For programming concepts, prefer a concrete snippet over an abstract description almost
   always. For arithmetic, only include \`code\` if there is genuinely code to show.
5. PLAIN LANGUAGE. A student two grades below the target concept should understand what
   is being asked, even if they cannot answer it.
6. NO GIVEAWAYS. Do not restate the concept in the question. Test whether they hold it,
   do not remind them of it.
7. TYPESET THE MATHS. Wrap every expression in single dollars and write LaTeX inside them:
   $\\frac{2}{5} \\div \\frac{3}{4}$, $x^2 - 9$, $\\int x e^x\\,dx$, $\\sqrt{2}$. It is rendered
   properly, so "(2)/(5)" is simply worse. Leave prose outside the dollars — the delimiters
   are for expressions, not sentences. Source code goes in the code field, never in LaTeX.

Reply only with the requested JSON.`;

export type ProbeRequest = {
  graph: SkillGraph;
  nodeId: string;
  format: ProbeFormat;
  /** Vary generated probes so a learner re-scanning does not see the same question. */
  variant?: number;
};

function brief(graph: SkillGraph, nodeId: string): string {
  const node = graph.nodes[nodeId];
  if (!node) throw new Error(`unknown node: ${nodeId}`);

  // Everything that builds on this node is off limits — using it would smuggle in later
  // material and make a failure here ambiguous.
  const banned = [...descendantsOf(graph, nodeId)]
    .map((id) => graph.nodes[id]?.label)
    .filter(Boolean)
    .slice(0, 25);

  const misconceptions = node.misconceptions
    .map((m) => `  - ${m.id}: ${m.text}`)
    .join("\n");

  return `TARGET CONCEPT
  label: ${node.label}
  claim: ${node.statement}
  normally taught around grade ${node.typicalGrade}

MISCONCEPTIONS (each distractor must embody one of these, tagged by id)
${misconceptions}

BANNED — the probe must not require any of these:
${banned.map((b) => `  - ${b}`).join("\n")}`;
}

export type AuthoredProbe =
  | { format: "mcq"; probe: GeneratedProbe; optionCount: number }
  | { format: "short"; probe: GeneratedShortProbe; optionCount: undefined };

export async function authorProbe(request: ProbeRequest): Promise<AuthoredProbe> {
  const { graph, nodeId, format, variant = 0 } = request;
  const node = graph.nodes[nodeId];
  if (!node) throw new Error(`unknown node: ${nodeId}`);

  const context = brief(graph, nodeId);
  const nudge =
    variant > 0
      ? `\n\nThis is variant ${variant + 1}. Use a different situation from the obvious one.`
      : "";

  if (format === "short") {
    const probe = await structured({
      system: SYSTEM,
      user: `${context}

Write a SHORT-ANSWER probe. The student types one word or one number — there is nothing
to pick from, which is the point: it removes guessing entirely.
List every spelling and form that should count as correct.${nudge}`,
      schema: GeneratedShortProbeSchema,
      kind: "probe",
    });
    return { format: "short", probe, optionCount: undefined };
  }

  // One option per documented misconception, plus the correct answer. Asking for more
  // than the node can support forces the model to reuse a misconception across two
  // distractors, and the learner's choice stops identifying which idea they hold.
  const options = Math.min(4, node.misconceptions.length + 1);

  let issues: ProbeIssue[] = [];
  for (let attempt = 0; attempt < 3; attempt++) {
    const raw = await structured({
      system: SYSTEM,
      user: `${context}

Write a ${options}-OPTION multiple-choice probe. Exactly one option is correct and carries
no misconception id. Each of the other ${options - 1} embodies a DIFFERENT listed
misconception and carries that misconception's id. Never use the same misconception
twice.${nudge}${attempt > 0 ? `\n\nYour previous attempt was rejected: ${describe(issues)}. Fix it.` : ""}`,
      schema: GeneratedProbeSchema,
      kind: "probe",
    });

    const probe = normaliseProbe(raw);
    issues = validateProbe(node, probe);
    if (issues.length === 0) return { format: "mcq", probe, optionCount: probe.choices.length };
  }

  throw new ContentUnavailable(
    `probe for ${nodeId} failed validation three times: ${describe(issues)}`,
  );
}

const describe = (issues: ProbeIssue[]): string =>
  issues.map((i) => ("misconceptionId" in i ? `${i.kind} (${i.misconceptionId})` : i.kind)).join(", ");
