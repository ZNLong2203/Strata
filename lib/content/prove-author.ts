import * as z from "zod/v4";
import { structured } from "./client";

/**
 * Write the multiple choice for a question the student brought themselves.
 *
 * Prove hands back the exact question they failed, which is the one moment the loop visibly
 * closes — and for anything typed or photographed there is no answer key, so without this
 * the screen simply could not be shown. It was unreachable for every scan that did not
 * start from one of five buttons.
 *
 * Generated once per session and stored, so a student who reloads sees the same four
 * options in the same order rather than a fresh question wearing the old one's clothes.
 */
const ProveSchema = z.object({
  options: z.array(
    z.object({
      text: z.string().describe("A complete answer, as a student would write it"),
      correct: z.boolean(),
      why: z.string().describe("For a wrong option: the mistake it comes from. Six words"),
    }),
  ),
});

const SYSTEM = `You write the answer options for a question a student is about to re-attempt,
having just repaired the concept underneath it.

Exactly four options, exactly one correct.

The three wrong ones must be the answers this question actually produces when someone makes
a specific mistake — the mistake the repair was about, and two neighbouring ones. Never
random values, never obviously silly. A student who has not understood should find a wrong
option attractive; that is what makes getting it right mean something.

Typeset mathematics with single dollars and LaTeX inside: $\\frac{3}{4}$, $x^2$. Write code
plainly, never as LaTeX.

Reply only with the requested JSON.`;

export async function authorProveOptions(args: {
  question: string;
  /** The concept that was repaired — the wrong answers should be what missing it produces. */
  rootStatement?: string;
  studentAnswer?: string;
}): Promise<{ id: string; text: string; correct?: boolean }[]> {
  const result = await structured({
    system: SYSTEM,
    user: `THE QUESTION
${args.question}
${args.studentAnswer ? `\nWHAT THEY ANSWERED THE FIRST TIME\n${args.studentAnswer}` : ""}
${args.rootStatement ? `\nTHE IDEA THEY HAVE JUST REPAIRED\n${args.rootStatement}` : ""}

Write four options for it.`,
    schema: ProveSchema,
    kind: "prove-options",
  });

  const letters = ["A", "B", "C", "D"];
  const options = result.options.slice(0, 4);

  // Constrained decoding guarantees the shape, not that exactly one is right. A screen with
  // no correct answer, or two, is worse than not showing it.
  const correct = options.filter((o) => o.correct);
  if (options.length < 3 || correct.length !== 1) {
    throw new Error(`prove options came back with ${correct.length} correct of ${options.length}`);
  }

  return options.map((option, index) => ({
    id: letters[index]!,
    text: option.text,
    ...(option.correct ? { correct: true as const } : {}),
  }));
}
