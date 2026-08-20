import Link from "next/link";
import { startFromSeedQuestion } from "@/app/actions/scan";
import { SEED_QUESTIONS } from "@/data/seed/questions";
import { getGraph } from "@/lib/graphs";
import { ancestors } from "@/lib/scan-engine/graph";

/**
 * Pick the question that broke you.
 *
 * The concept count under each question is the first moment the tool shows it knows
 * something — "47 concepts beneath this, deepest is grade 5" says, before a single
 * question is asked, that there is a structure under here worth digging through.
 */
const SUBJECT_LABELS: Record<string, string> = {
  math: "Mathematics",
  cs: "Computer science",
};

/** Grouped so a second subject reads as breadth rather than as three more questions. */
function bySubject(): Record<string, typeof SEED_QUESTIONS> {
  const grouped: Record<string, typeof SEED_QUESTIONS> = {};
  for (const question of SEED_QUESTIONS) (grouped[question.subject] ??= []).push(question);
  return grouped;
}

export default function SeedScreen() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col justify-center px-6 py-20">
      <Link href="/" className="eyebrow text-ink-faint hover:text-ink-muted transition-colors">
        ← Strata
      </Link>

      <h1 className="font-display mt-8 text-3xl leading-tight font-semibold text-balance sm:text-4xl">
        Which one did you get wrong?
      </h1>
      <p className="text-ink-muted mt-4 max-w-lg">
        Strata will not explain it. It will find out what broke underneath it.
      </p>

      {Object.entries(bySubject()).map(([subject, questions]) => (
        <section key={subject} className="mt-10">
          <p className="eyebrow text-ink-faint mb-3">{SUBJECT_LABELS[subject] ?? subject}</p>
          <ul className="flex flex-col gap-3">
            {questions.map((seed) => {
              const graph = getGraph(seed.subject, seed.targetNodeId);
              const beneath = ancestors(graph, seed.targetNodeId);
              const deepest = Math.min(
                ...[...beneath].map((id) => graph.nodes[id]?.typicalGrade ?? 99),
              );

              return (
                <li key={seed.id}>
                  <form action={startFromSeedQuestion}>
                    <input type="hidden" name="questionId" value={seed.id} />
                    <button
                      type="submit"
                      className="border-hairline bg-panel hover:border-drill/60 hover:bg-raised w-full rounded-sm border p-5 text-left transition-all"
                    >
                      <p className="font-mono text-[15px] leading-relaxed whitespace-pre-wrap">
                        {seed.question}
                      </p>
                      <p className="text-ink-faint mt-2 text-sm">{seed.verdict}</p>
                      <p className="text-ink-faint mt-4 font-mono text-[11px]">
                        <span className="text-drill">{beneath.size} concepts</span> beneath
                        this · deepest reaches grade {deepest}
                      </p>
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <p className="text-ink-faint mt-10 text-xs">
        Typing your own question is coming. These are the seeded subjects, and every one of
        them runs the scan with no model calls at all.
      </p>
    </main>
  );
}
