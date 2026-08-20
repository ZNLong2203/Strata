import Link from "next/link";
import { notFound } from "next/navigation";
import { replayScan } from "@/lib/session";
import { damageChain } from "@/lib/scan-engine";

export const dynamic = "force-dynamic";

/**
 * Repair: rebuild upward from the fracture, one step at a time.
 *
 * Steps are revealed one at a time rather than listed. Seeing "4 steps remaining" at the
 * moment you have just been told your foundation broke five years ago is the point where
 * people close the tab.
 */
export default async function RepairScreen({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  const scan = await replayScan(sessionId);
  if (!scan) notFound();
  const { state, step } = scan;

  if (step.kind !== "fracture") {
    return (
      <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-6">
        <p className="text-ink-muted">This scan has no fracture to repair.</p>
        <Link href="/scan" className="text-drill mt-4 text-sm">
          Scan a question →
        </Link>
      </main>
    );
  }

  const links = damageChain(state.graph, state.belief, step.path);

  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center px-6 py-16">
      <p className="eyebrow text-healed">Repair · bottom up</p>
      <h1 className="font-display mt-5 text-3xl leading-tight font-semibold">
        {links.length} steps, starting at the bottom.
      </h1>
      <p className="text-ink-muted mt-5">
        Each step is one idea reframed, one thing to drag, and one check. Nothing here is a
        video — you have already watched enough explanations of this.
      </p>

      <ol className="border-hairline mt-8 divide-y divide-[var(--color-hairline)] border-y">
        {links.map((link, index) => (
          <li key={link.nodeId} className="flex items-center gap-4 py-4">
            <span className="text-ink-faint w-6 font-mono text-xs">{index + 1}</span>
            <span className="flex-1 text-[15px]">{link.label}</span>
            <span className="text-ink-faint font-mono text-[11px]">Gr {link.grade}</span>
          </li>
        ))}
      </ol>

      <p className="text-ink-faint mt-8 text-xs">
        Interactive repair steps land next — this screen currently shows the plan the
        engine computed, not the lesson.
      </p>

      <Link
        href={`/scan/${sessionId}/fracture`}
        className="text-ink-faint hover:text-ink-muted mt-8 w-fit text-sm transition-colors"
      >
        ← Back to the fracture
      </Link>
    </main>
  );
}
