import {
  startFromPhoto,
  startFromSample,
  startFromSeedQuestion,
  startFromText,
} from "@/app/actions/start";
import { StartForms } from "@/components/StartForms";
import { Sheet } from "@/components/Sheet";
import { Typeset } from "@/components/Typeset";
import { SEED_QUESTIONS } from "@/data/seed/questions";
import { getGraph } from "@/lib/graphs";
import { ancestors } from "@/lib/scan-engine/graph";

/**
 * Locating a question usually takes two seconds and occasionally takes a minute, because
 * a skill nobody has asked about before makes the graph grow before the scan can start.
 * The platform default would cut that off partway through and leave a half-written graph.
 */
export const maxDuration = 300;

const SUBJECT_LABELS: Record<string, string> = {
  math: "Mathematics",
  cs: "Computer science",
};

/** Grouped so a second subject reads as breadth rather than three more questions. */
function bySubject(): Record<string, typeof SEED_QUESTIONS> {
  const grouped: Record<string, typeof SEED_QUESTIONS> = {};
  for (const question of SEED_QUESTIONS) (grouped[question.subject] ??= []).push(question);
  return grouped;
}

/**
 * Pick the question that broke you.
 *
 * The concept count under each one is the first moment the tool shows it knows something.
 * "Forty-seven concepts beneath this, deepest reaches grade four" says, before a single
 * question is asked, that there is a structure down there worth digging through.
 */
export default function SeedScreen() {
  return (
    <Sheet sheetRef="Sheet 2 · Select" back={{ href: "/", label: "Home" }}>
      <h1 className="display text-3xl leading-tight font-semibold sm:text-[2.25rem]">
        What did you get wrong?
      </h1>
      <p className="text-ink-mid mt-4 max-w-lg text-[17px]">
        Strata will not explain it. It will find out what broke underneath it — bring
        anything from arithmetic to calculus, or any programming question.
      </p>

      <StartForms
        photoAction={startFromPhoto}
        textAction={startFromText}
        sampleAction={startFromSample}
      />

      <p className="label text-ink-faint mt-10">C · Or start from one of these</p>

      {Object.entries(bySubject()).map(([subject, questions]) => (
        <section key={subject} className="mt-5">
          <p className="label text-ink-faint border-hairline mb-3 border-b pb-1.5">
            {SUBJECT_LABELS[subject] ?? subject}
          </p>

          <ul className="grid gap-3 sm:grid-cols-2">
            {questions.map((seed) => {
              const graph = getGraph(seed.subject, seed.targetNodeId);
              const beneath = ancestors(graph, seed.targetNodeId);
              const deepest = Math.min(
                ...[...beneath].map((id) => graph.nodes[id]?.typicalGrade ?? 99),
              );

              return (
                <li key={seed.id}>
                  <form action={startFromSeedQuestion} className="h-full">
                    <input type="hidden" name="questionId" value={seed.id} />
                    <button
                      type="submit"
                      className="border-hairline bg-paper-raised hover:border-rule flex h-full w-full flex-col border-2 p-4 text-left transition-colors"
                    >
                      {/* Code keeps its monospace and its newlines; maths gets typeset. */}
                      {seed.subject === "cs" ? (
                        <p className="font-mono text-[14px] leading-relaxed whitespace-pre-wrap">
                          {seed.question}
                        </p>
                      ) : (
                        <Typeset as="p" className="text-[17px] leading-relaxed" text={seed.question} />
                      )}
                      <Typeset as="p" className="text-ink-mid mt-2.5 text-[14px]" text={seed.verdict} />
                      <p className="label text-ink-faint border-hairline mt-auto border-t pt-2.5">
                        <span className="text-rust">{beneath.size} concepts</span> beneath ·
                        deepest gr {String(deepest).padStart(2, "0")}
                      </p>
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <p className="text-ink-faint mt-9 text-[13px]">
        Typing your own question is coming. These are the seeded subjects, and every one of
        them runs the scan with no model calls at all.
      </p>
    </Sheet>
  );
}
