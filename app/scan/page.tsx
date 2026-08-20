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

      <ul className="mt-10 flex flex-col gap-3">
        {SEED_QUESTIONS.map((seed) => {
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
                  className="border-hairline bg-panel hover:border-drill/60 hover:bg-raised group w-full rounded-sm border p-5 text-left transition-all"
                >
                  <p className="font-mono text-lg">{seed.question}</p>
                  <p className="text-ink-faint mt-2 text-sm">{seed.verdict}</p>
                  <p className="text-ink-faint mt-4 font-mono text-[11px]">
                    <span className="text-drill">{beneath.size} concepts</span> beneath this ·
                    deepest reaches grade {deepest}
                  </p>
                </button>
              </form>
            </li>
          );
        })}
      </ul>

      <p className="text-ink-faint mt-8 text-xs">
        Typing your own failed question is coming — these three are the seeded subjects,
        and they run with no model calls at all.
      </p>
    </main>
  );
}
