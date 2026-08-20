import { structured } from "./client";
import { GeneratedLessonSchema, type GeneratedLesson } from "./schemas";
import { SIM_KEYS, SIM_BRIEFS } from "@/lib/sims/catalogue";
import type { SkillGraph } from "@/lib/scan-engine/types";

/**
 * Write one repair step, aimed at the wrong idea this learner actually revealed.
 *
 * Two learners who fail the same node get different lessons here, because the probe
 * recorded *which* distractor they chose and each distractor is a named misconception.
 * That is the whole reason for tagging them: a lesson written against "you got fractions
 * wrong" is a re-explanation, and re-explanation is exactly what already failed them.
 */
const SYSTEM = `You write repair steps for Strata, a tool that has just told a student the
oldest broken idea underneath a question they failed.

The student has already had this concept explained to them, probably several times. Another
explanation is not the product. What they have never had is the specific sentence that
contradicts the specific wrong version they are carrying.

Write for someone who is embarrassed and slightly defensive. Do not be encouraging about
it, do not congratulate them, do not say "great question". Be direct and be brief — the
respect is in the brevity.

Rules:

1. THE REFRAME IS ONE SENTENCE. It must contradict the misconception head-on, not restate
   the correct rule in general. "The bar is a division sign, always" beats "fractions
   represent parts of a whole".
2. PICK A SIMULATION FROM THE LIST, OR PICK "none". Never invent one.

   Reach for a simulation whenever one plausibly fits — touching the idea is most of the
   value of a repair step, and anything involving sharing, splitting, quantities on a
   line, signs, or magnitudes almost always has a fit here. Fill its parameters exactly so
   the starting state is the case that breaks the misconception.

   Choose "none" only when the idea is genuinely abstract or procedural and no interaction
   in the list would show it — a manipulative that does not match teaches the wrong
   intuition and reads as padding. Declining is a correct answer, but it should be the
   uncommon one.
3. THE PREDICTION MUST BE ANSWERABLE WRONGLY. A prediction everyone gets right teaches
   nothing. The wrong options should be what someone holding this misconception would pick.
4. THE CHECK IS NOT THE PROBE AGAIN. It must need the reframed idea, in a situation the
   student has not just seen.
5. TYPESET THE MATHS. Wrap expressions in single dollars with LaTeX inside: $\\frac{3}{4}$,
   $x^2$, $\\int x\\,dx$. Prose stays outside the dollars.

Reply only with the requested JSON.`;

export type LessonRequest = {
  graph: SkillGraph;
  nodeId: string;
  /** Which wrong idea this learner revealed, if the probe captured one. */
  misconceptionId?: string;
  /** Where this step is heading — the skill they came in having failed. */
  targetLabel: string;
  stepIndex: number;
  totalSteps: number;
};

export async function authorLesson(request: LessonRequest): Promise<GeneratedLesson> {
  const { graph, nodeId, misconceptionId, targetLabel, stepIndex, totalSteps } = request;
  const node = graph.nodes[nodeId];
  if (!node) throw new Error(`unknown node: ${nodeId}`);

  const held = node.misconceptions.find((m) => m.id === misconceptionId);
  const aimed = held
    ? `THIS STUDENT'S ACTUAL WRONG IDEA — write against exactly this:
  "${held.text}"`
    : `No specific misconception was captured for this student. Aim at the most common one:
  "${node.misconceptions[0]?.text ?? "—"}"`;

  const lesson = await structured({
    system: SYSTEM,
    user: `CONCEPT TO REPAIR
  label: ${node.label}
  correct claim: ${node.statement}
  normally taught around grade ${node.typicalGrade}

${aimed}

WHERE THIS IS GOING
  This is step ${stepIndex + 1} of ${totalSteps}, rebuilding upward toward "${targetLabel}",
  which is what they failed today. Do not teach that yet.

AVAILABLE SIMULATIONS — choose exactly one key and fill its parameters:
${SIM_BRIEFS}`,
    schema: GeneratedLessonSchema,
    kind: "lesson",
  });

  // The schema constrains the key to the enum, but a parameter the component cannot read
  // renders an empty simulation, which is worse than a plain sentence.
  if (!SIM_KEYS.includes(lesson.simTemplate)) {
    throw new Error(`lesson chose an unknown simulation: ${lesson.simTemplate}`);
  }

  return lesson;
}
