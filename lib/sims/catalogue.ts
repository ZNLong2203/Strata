/**
 * The simulation registry, described for the model that selects from it.
 *
 * Simulations are hand-built React components. The model picks a key and fills its
 * parameters; it never generates code. That is a deliberate trade of spectacle for
 * reliability — generated simulations take half a minute and occasionally render
 * nonsense, and a diagnostic tool that embarrasses itself in front of the person it just
 * told "your foundation broke five years ago" has lost them.
 */
export const SIM_KEYS = [
  "fraction-bar",
  "number-line",
  "stack-frames",
  "name-binding",
  "none",
] as const;

export type SimKey = (typeof SIM_KEYS)[number];

export const SIM_BRIEFS = `
fraction-bar
  Shows a quantity being shared. The student drags the number of people sharing, and the
  bar re-splits while "a/b" and "a ÷ b" update together above it.
  Use when: the student treats a fraction as a count of pieces rather than a division.
  params: { numerator: number, sharersInitial: number, sharersMax: number, unit: string }

number-line
  A draggable point on a line, with the expression's value tracking it live.
  Use when: the student's idea breaks down at negatives, at zero, or between whole numbers.
  params: { min: number, max: number, start: number, expression: "value" | "abs" | "negate" | "reciprocal" }

stack-frames
  Step a small recursive call through a visible call stack; frames push and pop.
  Use when: the student thinks a function call resumes where it left off, or that a
  variable is shared across calls.
  params: { fn: string, arg: number, depthLimit: number }

name-binding
  Drag name labels onto values. Two names can land on the same object.
  Use when: the student thinks a variable is a box that holds a value rather than a name
  bound to one.
  params: { names: string[], values: string[] }

none
  No simulation. The reframe and the check stand on their own.
  Use when: NONE of the above genuinely fits. A manipulative that does not match the idea
  is worse than no manipulative — it teaches the wrong intuition and it looks like
  padding. Abstract or late-curriculum concepts often belong here, and choosing it is a
  correct answer, not a failure.
  params: {}
`.trim();
