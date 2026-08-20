/**
 * Repair steps are authored in one batch on first entry, which takes a few seconds. Say
 * what is happening rather than showing a spinner — the wait is the tool writing four
 * lessons against the specific wrong idea this student just revealed, and that is worth
 * knowing.
 */
export default function RepairLoading() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center px-6">
      <p className="eyebrow text-drill">Forging the repair</p>
      <h1 className="font-display mt-5 text-2xl leading-snug font-semibold">
        Writing each step against the version you actually hold.
      </h1>
      <p className="text-ink-muted mt-4 max-w-md text-sm">
        Not a general explanation of the concept — you have had those. These are aimed at
        the specific wrong idea your answers revealed.
      </p>
      <div className="bg-hairline mt-8 h-[3px] w-full max-w-xs overflow-hidden rounded-full">
        <div className="bg-drill h-full w-1/3 animate-pulse" />
      </div>
    </main>
  );
}
