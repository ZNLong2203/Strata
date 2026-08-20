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

/**
 * Computer science. Same engine, same gauge, a completely different curriculum — which is
 * the point of shipping a second subject rather than more questions in the first.
 */
SEED_QUESTIONS.push(
  {
    id: "recursion-sum",
    subject: "cs",
    targetNodeId: "recursion",
    question: "def total(n):\n    if n == 0: return 0\n    total(n - 1) + n",
    verdict: "Returns None for every input. You cannot see why.",
    grade: 12,
    proveOptions: [
      { id: "A", text: "return total(n - 1) + n", correct: true },
      { id: "B", text: "total = total(n - 1) + n" },
      { id: "C", text: "print(total(n - 1) + n)" },
      { id: "D", text: "total(n - 1); return n" },
    ],
  },
  {
    id: "swap-bug",
    subject: "cs",
    targetNodeId: "frames-are-independent",
    question: "def bump(x):\n    x = x + 1\n\nn = 5\nbump(n)\nprint(n)",
    verdict: "You expected 6. It printed 5.",
    grade: 11,
    proveOptions: [
      { id: "A", text: "5 — bump rebinds its own local name x", correct: true },
      { id: "B", text: "6 — x and n are the same variable" },
      { id: "C", text: "6 — functions change the values passed in" },
      { id: "D", text: "None — bump has no return statement" },
    ],
  },
);
