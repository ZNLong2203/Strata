import * as z from "zod/v4";

/**
 * Schemas are declared once and used twice: converted to JSON Schema to constrain the
 * model's decoding, and re-parsed on the way back to guarantee what the rest of the
 * codebase receives.
 */

export const MisconceptionSchema = z.object({
  id: z
    .string()
    .describe("kebab-case, stable, specific to the wrong idea — e.g. 'three-pieces'"),
  text: z.string().describe("How a learner holding this would put it, in their own words"),
});

export const GeneratedNodeSchema = z.object({
  id: z.string().describe("kebab-case identifier, unique within the subject"),
  label: z.string().describe("Short human label, under six words. Shown in the damage chain"),
  statement: z.string().describe("The precise claim this node tests, in one sentence"),
  typicalGrade: z.number().int().min(1).max(13),
  prereqs: z.array(z.string()).describe("ids of nodes that must be held first"),
  misconceptions: z.array(MisconceptionSchema).min(1).max(4),
});

/**
 * No `minItems`/`maxItems` on this array, deliberately.
 *
 * Gemini rejects length bounds on a top-level array of objects with a bare 400 that names
 * no field, and it cost an hour to find. Size is asked for in the prompt and enforced in
 * code after parsing, which is where it belonged anyway — a constraint the provider
 * silently refuses is not a constraint, and one it accepts is still worth re-checking.
 */
export const GeneratedGraphSchema = z.object({
  nodes: z.array(GeneratedNodeSchema),
});

export const MIN_SYNTHESISED_NODES = 10;
export const MAX_SYNTHESISED_NODES = 45;

export const ProbeChoiceSchema = z.object({
  id: z.string().describe("A, B, C or D"),
  text: z.string(),
  /**
   * The id of the misconception this distractor embodies, or omitted for the correct
   * answer. This is what turns "you were wrong" into "you were wrong in this way".
   */
  misconceptionId: z.string().optional(),
});

/**
 * A snippet the question is about.
 *
 * Required whenever a probe refers to "a function", "this code" or "the following" —
 * asking what a recursive function does without showing the function is asking the student
 * to imagine one, which measures their imagination rather than the concept.
 */
const CodeField = z
  .string()
  .optional()
  .describe(
    "The exact code the question refers to, if any. Plain source, 3-8 lines, no fences, no commentary",
  );

export const GeneratedProbeSchema = z.object({
  prompt: z.string().describe("Answerable in under 25 seconds with no calculator"),
  code: CodeField,
  /**
   * Three or four, never padded. A node with only two documented misconceptions can
   * support three honest options; forcing a fourth makes the model reuse a misconception
   * across two distractors, and then the learner's choice no longer identifies which
   * wrong idea they hold. Fewer options raise the guess rate, and the guess rate is
   * measured from the probe rather than assumed.
   */
  choices: z.array(ProbeChoiceSchema).min(3).max(4),
  answerId: z.string(),
});

export const GeneratedShortProbeSchema = z.object({
  prompt: z.string().describe("Answerable in one word or one number, no calculator"),
  code: CodeField,
  acceptable: z
    .array(z.string())
    .min(1)
    .describe("Every answer that should count as correct, lower-case"),
});

export const GeneratedLessonSchema = z.object({
  reframe: z
    .string()
    .describe("One sentence that corrects the misconception. Plain language, no hedging"),
  simTemplate: z
    .enum(["fraction-bar", "number-line", "stack-frames", "name-binding", "none"])
    .describe(
      "Which hand-built simulation fits, or 'none' when none genuinely does. Never invent one",
    ),
  simParams: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
  predictQuestion: z.string().describe("Asked before the learner may touch the simulation"),
  predictOptions: z.array(z.string()).length(3),
  predictAnswerIndex: z.number().int().min(0).max(2),
  checkQuestion: z.string(),
  checkAnswer: z.string(),
});

export type GeneratedGraph = z.infer<typeof GeneratedGraphSchema>;
export type GeneratedProbe = z.infer<typeof GeneratedProbeSchema>;
export type GeneratedShortProbe = z.infer<typeof GeneratedShortProbeSchema>;
export type GeneratedLesson = z.infer<typeof GeneratedLessonSchema>;
