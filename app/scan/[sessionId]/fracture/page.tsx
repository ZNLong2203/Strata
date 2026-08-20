import Link from "next/link";
import { notFound } from "next/navigation";
import { DamageChain } from "@/components/DamageChain";
import { DrillGauge } from "@/components/DrillGauge";
import { gradeLadder } from "@/lib/graphs";
import { replayScan } from "@/lib/session";
import { damageChain } from "@/lib/scan-engine";

export const dynamic = "force-dynamic";

export default async function FractureScreen({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  const scan = await replayScan(sessionId);
  if (!scan) notFound();
  const { session, state, step } = scan;

  if (step.kind === "probe") {
    return <SoundFoundation sessionId={sessionId} deepest={Math.min(...gradeLadder(state.graph))} />;
  }

  if (step.kind === "solid") {
    return <SoundFoundation sessionId={sessionId} deepest={Math.min(...gradeLadder(state.graph))} />;
  }

  const links = damageChain(state.graph, state.belief, step.path);
  const root = state.graph.nodes[step.rootId];

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl items-center gap-16 px-6 py-16 max-lg:flex-col max-lg:items-stretch">
      <div className="flex-1">
        <p className="eyebrow text-fracture">Root fracture found</p>

        <h1 className="font-display mt-5 text-3xl leading-tight font-semibold text-balance sm:text-[2.4rem]">
          “{root?.statement}”
        </h1>

        <dl className="border-hairline mt-6 flex gap-8 border-y py-4 font-mono text-xs">
          <div>
            <dt className="text-ink-faint">normally taught</dt>
            <dd className="text-ink mt-1 text-sm">Grade {root?.typicalGrade}</dd>
          </div>
          <div>
            <dt className="text-ink-faint">buried</dt>
            <dd className="text-ink mt-1 text-sm">{step.years} years</dd>
          </div>
          <div>
            <dt className="text-ink-faint">confidence</dt>
            <dd className="text-ink mt-1 text-sm">{Math.round(step.confidence * 100)}%</dd>
          </div>
          <div>
            <dt className="text-ink-faint">questions asked</dt>
            <dd className="text-ink mt-1 text-sm">{state.asked.length}</dd>
          </div>
        </dl>

        <p className="text-ink-muted mt-8 text-sm">
          Because this gave way, everything resting on it has been unsteady since:
        </p>

        <div className="mt-6">
          <DamageChain links={links} />
        </div>

        <div className="mt-10 flex flex-wrap items-center gap-4">
          <Link
            href={`/scan/${sessionId}/repair`}
            className="bg-ink text-void hover:bg-healed rounded-sm px-6 py-3 text-sm font-semibold transition-colors"
          >
            Rebuild from the bottom → {links.length} steps
          </Link>
          <Link href="/scan" className="text-ink-faint hover:text-ink-muted text-sm transition-colors">
            Scan another question
          </Link>
        </div>

        <p className="text-ink-faint mt-6 max-w-lg text-xs leading-relaxed">
          Confidence is what the evidence supports, not a slogan. {state.asked.length} noisy
          answers cannot single out one idea from {Object.keys(state.rootPosterior).length}{" "}
          with certainty — so it is reported rather than hidden, and the chain shows the
          neighbours it was weighing.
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
        className="border-hairline bg-panel/60 w-52 shrink-0 rounded-sm border p-4 max-lg:w-full"
      />
    </main>
  );
}

/** Not every scan finds a fracture, and the honest outcome deserves a real screen. */
function SoundFoundation({ sessionId, deepest }: { sessionId: string; deepest: number }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-6 py-16">
      <p className="eyebrow text-healed">No fracture</p>
      <h1 className="font-display mt-5 text-3xl leading-tight font-semibold">
        Your foundation is sound.
      </h1>
      <p className="text-ink-muted mt-5">
        Strata probed down to grade {deepest} and found nothing broken underneath. The
        problem is the newest skill itself, not the ground it stands on — which is a much
        easier thing to fix.
      </p>
      <Link
        href="/scan"
        className="bg-ink text-void hover:bg-drill mt-8 w-fit rounded-sm px-6 py-3 text-sm font-semibold transition-colors"
      >
        Scan another question
      </Link>
      <p className="text-ink-faint mt-6 font-mono text-[11px]">session {sessionId.slice(0, 8)}</p>
    </main>
  );
}
