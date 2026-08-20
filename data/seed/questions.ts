/**
 * Questions students actually get wrong, each mapped to the skill it tests.
 *
 * The seed screen offers these as one-click entries. Typing your own failed question is
 * the honest path, but it is also friction at the exact moment a frustrated student is
 * deciding whether to bother — and it is friction in a two-minute demo. Every one of
 * these reaches a different target, so the same engine visibly handles more than one
 * starting point.
 */
export type SeedQuestion = {
  id: string;
  subject: string;
  targetNodeId: string;
  question: string;
  /** Shown under the question — what a student would have been told about their answer. */
  verdict: string;
  grade: number;
  /**
   * The Prove screen hands back this exact question at the end. Multiple choice, and
   * hand-written rather than generated: this is the one answer in the product that must
   * be right, and the distractors are the specific mistakes the fracture used to cause.
   */
  proveOptions: { id: string; text: string; correct?: true }[];
};

export const SEED_QUESTIONS: SeedQuestion[] = [
  {
    id: "int-by-parts",
    subject: "math",
    targetNodeId: "integration-by-parts",
    question: "∫ x · eˣ dx",
    verdict: "You wrote (x²/2)·eˣ. Marked wrong, no explanation.",
    grade: 12,
    proveOptions: [
      { id: "A", text: "x·eˣ − eˣ + C", correct: true },
      { id: "B", text: "(x²/2)·eˣ + C" },
      { id: "C", text: "x·eˣ + eˣ + C" },
      { id: "D", text: "eˣ·(x²/2 + x) + C" },
    ],
  },
  {
    id: "quotient",
    subject: "math",
    targetNodeId: "quotient-rule",
    question: "Differentiate  f(x) = (3x + 1) / (x − 2)",
    verdict: "You differentiated the top and the bottom separately.",
    grade: 11,
    proveOptions: [
      { id: "A", text: "−7 / (x − 2)²", correct: true },
      { id: "B", text: "3 / 1" },
      { id: "C", text: "7 / (x − 2)²" },
      { id: "D", text: "(3x + 1) / (x − 2)²" },
    ],
  },
  {
    id: "simplify",
    subject: "math",
    targetNodeId: "simplify-rational",
    question: "Simplify  (x² + 3x) / (x + 3)",
    verdict: "You cancelled the x and the 3 and got x + x.",
    grade: 9,
    proveOptions: [
      { id: "A", text: "x,  for x ≠ −3", correct: true },
      { id: "B", text: "x + x" },
      { id: "C", text: "x² + 3x − x − 3" },
      { id: "D", text: "x + 3" },
    ],
  },
];

export const seedQuestionById = (id: string): SeedQuestion | undefined =>
  SEED_QUESTIONS.find((q) => q.id === id);
