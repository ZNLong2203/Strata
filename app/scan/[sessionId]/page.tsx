import { notFound, redirect } from "next/navigation";
import { submitAnswer } from "@/app/actions/scan";
import { DrillGauge, type Visited } from "@/components/DrillGauge";
import { ProbeCard } from "@/components/ProbeCard";
import { gradeLadder } from "@/lib/graphs";
import { getProbe } from "@/lib/probes";
import { replayScan } from "@/lib/session";
import { MAX_PROBES } from "@/lib/scan-engine/types";

export const dynamic = "force-dynamic";

export default async function ScanScreen({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  const scan = await replayScan(sessionId);
  if (!scan) notFound();
  const { session, state, step } = scan;

  if (step.kind !== "probe") redirect(`/scan/${sessionId}/fracture`);

  const probe = await getProbe(step.nodeId, step.format, session.subjectId);

  const visited: Visited[] = state.observations
    .filter((o) => o.nodeId !== state.graph.targetId)
    .map((o) => ({
      grade: state.graph.nodes[o.nodeId]?.typicalGrade ?? 0,
      correct: o.correct,
    }));

  const currentGrade = state.graph.nodes[step.nodeId]?.typicalGrade ?? null;

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl items-center gap-16 px-6 py-16 max-lg:flex-col max-lg:items-stretch max-lg:justify-center">
      <div className="flex flex-1 justify-center">
        <ProbeCard
          probe={probe}
          sessionId={sessionId}
          asked={state.asked.length}
          estimate={estimateTotal(state.asked.length, state.entropyTrace.at(-1) ?? 4)}
          action={submitAnswer}
        />
      </div>

      <DrillGauge
        grades={gradeLadder(state.graph)}
        currentGrade={currentGrade}
        visited={visited}
        phase="drilling"
        className="border-hairline bg-panel/60 w-52 shrink-0 rounded-sm border p-4 max-lg:w-full"
      />
    </main>
  );
}

/**
 * An honest estimate rather than a fixed denominator.
 *
 * Remaining uncertainty is the entropy of the posterior over where the fracture lies, and
 * a short-answer probe buys roughly 0.6 bits of it. So the count shown to the learner
 * falls as the search converges — and the tilde in "question 3 of ~5" is doing real work,
 * because a lucky answer genuinely can end the scan two questions early.
 */
function estimateTotal(asked: number, entropy: number): number {
  const remaining = Math.max(1, Math.ceil(entropy / 0.6));
  return Math.min(MAX_PROBES, asked + remaining);
}
