import { notFound, redirect } from "next/navigation";
import { submitAnswer, undoLastAnswer } from "@/app/actions/scan";
import { DrillGauge, type Visited } from "@/components/DrillGauge";
import { ProbeCard } from "@/components/ProbeCard";
import { Sheet } from "@/components/Sheet";
import { gradeLadder } from "@/lib/graphs";
import { getProbe } from "@/lib/probes";
import { replayScan } from "@/lib/session";
import { MAX_PROBES } from "@/lib/scan-engine/types";

export const dynamic = "force-dynamic";

const SUBJECT_LABELS: Record<string, string> = { math: "Mathematics", cs: "Computer science" };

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
    <Sheet
      stage="scan"
      wide
      sessionId={sessionId}
      subject={SUBJECT_LABELS[session.subjectId]}
      sheetRef={`Log ${sessionId.slice(0, 6).toUpperCase()}`}
    >
      <div className="flex flex-col gap-10 lg:flex-row lg:items-start lg:justify-center lg:gap-14">
        <ProbeCard
          probe={probe}
          sessionId={sessionId}
          asked={state.asked.length}
          estimate={estimateTotal(state.asked.length, state.entropyTrace.at(-1) ?? 4)}
          action={submitAnswer}
          undoAction={undoLastAnswer}
        />

        <DrillGauge
          grades={gradeLadder(state.graph)}
          currentGrade={currentGrade}
          visited={visited}
          phase="drilling"
          className="w-[12.5rem] shrink-0 max-lg:w-full max-lg:max-w-[12.5rem]"
        />
      </div>
    </Sheet>
  );
}

/**
 * An honest estimate rather than a fixed denominator.
 *
 * Remaining uncertainty is the entropy of the posterior over where the fracture lies, and
 * a short-answer probe buys roughly 0.6 bits of it, so the count falls as the search
 * converges. The tilde in "question 3 of ~5" is doing real work: a lucky answer genuinely
 * can end the scan two questions early.
 */
function estimateTotal(asked: number, entropy: number): number {
  const remaining = Math.max(1, Math.ceil(entropy / 0.6));
  return Math.min(MAX_PROBES, asked + remaining);
}
