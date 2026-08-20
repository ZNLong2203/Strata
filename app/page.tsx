import Link from "next/link";

/**
 * Six seconds to understand the product, one thing to click.
 *
 * No navigation bar, no feature grid, no pricing. A stranger who reads the headline and
 * nothing else should already know what this does — which is the same test the two-minute
 * demo has to pass.
 */
export default function Landing() {
  return (
    <main className="relative min-h-dvh overflow-hidden">
      <StrataBackdrop />

      <div className="relative mx-auto flex min-h-dvh max-w-3xl flex-col justify-center px-6 py-24">
        <p className="eyebrow text-ink-faint">Strata</p>

        <h1 className="font-display mt-6 text-[clamp(2.5rem,8vw,4.5rem)] leading-[0.95] font-extrabold tracking-tight text-balance">
          <span className="text-ink-faint">You didn&apos;t fail algebra.</span>
          <br />
          You failed <span className="text-fracture">fractions</span>.
          <br />
          <span className="text-ink-faint">Four years ago.</span>
        </h1>

        <p className="text-ink-muted mt-8 max-w-xl text-lg leading-relaxed">
          Every study tool explains the question you just got wrong. Strata goes the other
          way — it drills backwards through everything holding that question up, and finds
          the idea that actually broke.
        </p>

        <div className="mt-10 flex flex-wrap items-center gap-4">
          <Link
            href="/scan"
            className="bg-ink text-void hover:bg-drill rounded-sm px-7 py-3.5 text-sm font-semibold transition-colors"
          >
            Start with a question you got wrong
          </Link>
          <span className="text-ink-faint font-mono text-xs">~5 questions · no account</span>
        </div>
      </div>
    </main>
  );
}

/** A cross-section of rock: cool and sharp at the surface, warm and old with depth. */
function StrataBackdrop() {
  const layers = [
    "bg-strata-0",
    "bg-strata-1",
    "bg-strata-2",
    "bg-strata-3",
    "bg-strata-4",
    "bg-strata-5",
  ];
  return (
    <div aria-hidden="true" className="absolute inset-0 flex flex-col opacity-45">
      {layers.map((layer, index) => (
        <div
          key={layer}
          className={`stratum flex-1 ${layer}`}
          style={{ flexGrow: 1 + index * 0.35 }}
        />
      ))}
      <div className="from-void via-void/85 absolute inset-0 bg-gradient-to-r to-transparent" />
    </div>
  );
}
