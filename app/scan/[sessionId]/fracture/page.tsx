import Link from "next/link";
import { notFound } from "next/navigation";
import { DamageChain } from "@/components/DamageChain";
import { DrillGauge } from "@/components/DrillGauge";
import { Sheet } from "@/components/Sheet";
import { Typeset } from "@/components/Typeset";
import { gradeLadder } from "@/lib/graphs";
import { replayScan } from "@/lib/session";
import { damageChain } from "@/lib/scan-engine";
import { renderMath } from "@/lib/math";

export const dynamic = "force-dynamic";

const SUBJECT_LABELS: Record<string, string> = { math: "Mathematics", cs: "Computer science" };

export default async function FractureScreen({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  const scan = await replayScan(sessionId);
  if (!scan) notFound();
  const { session, state, step } = scan;

  const deepest = Math.min(...gradeLadder(state.graph));
  if (step.kind !== "fracture") {
    return <SoundFoundation sessionId={sessionId} deepest={deepest} />;
  }

  const links = damageChain(state.graph, state.belief, step.path).map((l) => ({
    ...l,
    labelHtml: renderMath(l.label),
  }));
  const root = state.graph.nodes[step.rootId];

  return (
    <Sheet
      stage="fracture"
      wide
      sessionId={sessionId}
      subject={SUBJECT_LABELS[session.subjectId]}
      sheetRef={`Log ${sessionId.slice(0, 6).toUpperCase()}`}
    >
      <div className="flex flex-col gap-10 lg:flex-row lg:items-start lg:gap-14">
        <div className="min-w-0 flex-1">
          <p className="label text-fracture">Root fracture located</p>

          <h1 className="display mt-4 text-[1.7rem] leading-[1.2] font-semibold sm:text-[2.15rem]">
            “<Typeset text={root?.statement ?? ""} />”
          </h1>

          <dl className="border-rule mt-6 grid grid-cols-2 gap-x-8 gap-y-4 border-y py-4 sm:grid-cols-4">
            {[
              ["Bed", `Grade ${root?.typicalGrade}`],
              ["Buried", `${step.years} years`],
              ["Confidence", `${Math.round(step.confidence * 100)}%`],
              ["Questions", String(state.asked.length)],
            ].map(([term, value]) => (
              <div key={term}>
                <dt className="label text-ink-faint">{term}</dt>
                <dd className="display mt-1 text-[15px] font-semibold">{value}</dd>
              </div>
            ))}
          </dl>

          <p className="text-ink-mid mt-7 text-[15px]">
            Because this bed gave way, everything resting on it has been unstable since:
          </p>

          <div className="mt-5">
            <DamageChain links={links} />
          </div>

          <div className="mt-9 flex flex-wrap items-center gap-5">
            <Link
              href={`/scan/${sessionId}/repair`}
              className="display border-rule bg-rule text-paper hover:bg-moss border-2 px-7 py-3 text-sm font-bold tracking-wide uppercase transition-colors"
            >
              Rebuild from the bottom · {links.length} steps
            </Link>
            <Link href="/scan" className="label text-ink-faint hover:text-ink transition-colors">
              Scan another question
            </Link>
          </div>

          <p className="text-ink-faint border-hairline mt-8 max-w-xl border-t pt-4 text-[13px] leading-relaxed">
            Confidence is what the evidence supports, not a slogan. {state.asked.length} noisy
            answers cannot single one idea out of{" "}
            {Object.keys(state.rootPosterior).length - 1} with certainty, so it is reported
            rather than hidden — and the chain above shows the neighbours it was weighing.
          </p>
        </div>

        <DrillGauge
          grades={gradeLadder(state.graph)}
          currentGrade={null}
          visited={state.observations
            .filter((o) => o.nodeId !== state.graph.targetId)
            .map((o) => ({
              grade: state.graph.nodes[o.nodeId]?.typicalGrade ?? 0,
              correct: o.correct,
            }))}
          phase="found"
          fractureGrade={root?.typicalGrade}
          className="w-[12.5rem] shrink-0 max-lg:w-full max-lg:max-w-[12.5rem]"
        />
      </div>
    </Sheet>
  );
}

/** Not every scan finds a fracture, and the honest outcome deserves a real screen. */
function SoundFoundation({ sessionId, deepest }: { sessionId: string; deepest: number }) {
  return (
    <Sheet stage="fracture" sheetRef={`Log ${sessionId.slice(0, 6).toUpperCase()}`}>
      <p className="label text-moss">No fracture</p>
      <h1 className="display mt-4 text-3xl leading-tight font-semibold">
        Your foundation is sound.
      </h1>
      <p className="text-ink-mid mt-5 max-w-lg text-[17px]">
        Strata probed down to grade {deepest} and found nothing broken underneath. The
        problem is the newest skill itself, not the ground it stands on — which is a much
        easier thing to fix.
      </p>
      <Link
        href="/scan"
        className="display border-rule bg-rule text-paper hover:bg-rust mt-8 w-fit border-2 px-7 py-3 text-sm font-bold tracking-wide uppercase transition-colors"
      >
        Scan another question
      </Link>
    </Sheet>
  );
}
