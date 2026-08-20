import Link from "next/link";

/**
 * The page frame every screen sits in.
 *
 * The previous build let each screen invent its own layout — a full-bleed hero here, a
 * two-column split there, a centred column somewhere else — so moving between them felt
 * like moving between three products, and nothing ever said where you were in the process.
 * A survey sheet solves both by convention: a title block at the top, a legend strip at the
 * bottom, registration marks at the corners, and the drawing in between.
 */

export type Stage = "scan" | "fracture" | "repair" | "prove";

const STAGES: { key: Stage; label: string }[] = [
  { key: "scan", label: "Scan" },
  { key: "fracture", label: "Fracture" },
  { key: "repair", label: "Repair" },
  { key: "prove", label: "Prove" },
];

export function Sheet({
  stage,
  sheetRef,
  subject,
  wide,
  sessionId,
  back,
  children,
}: {
  /** Omitted on the landing and seed screens, which are not part of the run. */
  stage?: Stage;
  /** Right-hand side of the title block — session, subject, whatever identifies this run. */
  sheetRef?: string;
  subject?: string;
  wide?: boolean;
  /** Enables the two exits a run needs: the machinery, and the way out. */
  sessionId?: string;
  /** Where "back" goes from here. Omitted on screens that are already the start. */
  back?: { href: string; label: string };
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh px-4 py-4 sm:px-8 sm:py-8">
      <div
        className={`border-rule relative mx-auto flex min-h-[calc(100dvh-2rem)] flex-col border-2 sm:min-h-[calc(100dvh-4rem)] ${
          wide ? "max-w-6xl" : "max-w-4xl"
        }`}
      >
        <RegistrationMarks />

        {/*
          No navigation bar. This is a linear run — scan, fracture, repair, prove — and
          there is nowhere else to be during it; a nav would compete with the question,
          which has to be the only thing on screen. What a run does need is two exits, and
          they live in the title block where they stay out of the way: a look at the
          machinery for anyone curious enough to want it, and a way to abandon and start
          over.
        */}
        <header className="border-rule flex items-center justify-between gap-4 border-b px-5 py-3 sm:px-8">
          <div className="flex items-baseline gap-4">
            <Link
              href="/"
              className="display text-[15px] font-bold tracking-[0.2em] uppercase transition-opacity hover:opacity-60"
            >
              Strata
            </Link>
            {back && (
              <Link
                href={back.href as never}
                className="border-hairline text-ink-mid hover:border-rule hover:text-ink inline-flex items-center gap-1.5 border px-2.5 py-1 text-[12.5px] font-medium transition-colors"
              >
                <span aria-hidden="true">←</span> {back.label}
              </Link>
            )}
          </div>

          <div className="flex items-center gap-4">
            {sessionId && (
              <Link
                href={`/scan/${sessionId}/map`}
                className="label text-ink-faint hover:text-rust hidden transition-colors sm:inline"
              >
                Technical view
              </Link>
            )}
            {sessionId && (
              <Link
                href="/scan"
                className="label text-ink-faint hover:text-rust transition-colors"
              >
                Start over
              </Link>
            )}
            <p className="label text-ink-faint text-right">
              {[subject, sheetRef].filter(Boolean).join(" · ")}
            </p>
          </div>
        </header>

        <main className="flex flex-1 flex-col justify-center px-5 py-10 sm:px-8 sm:py-12">
          {children}
        </main>

        {stage && <StageStrip current={stage} />}
      </div>
    </div>
  );
}

/**
 * Where you are, and what is still coming. Four steps is short enough to show the whole
 * run — a student who can see "Prove" waiting at the end knows this ends with the question
 * they walked in with, which is the thing worth knowing while answering probe four.
 */
function StageStrip({ current }: { current: Stage }) {
  const index = STAGES.findIndex((s) => s.key === current);

  return (
    <nav className="border-rule border-t px-5 py-3 sm:px-8" aria-label="Progress">
      <ol className="flex items-center gap-x-3 gap-y-1 max-sm:flex-wrap">
        {STAGES.map((s, i) => {
          const done = i < index;
          const active = i === index;

          return (
            <li key={s.key} className="flex items-center gap-2 sm:flex-1 sm:last:flex-none">
              <span
                className={`label flex items-center gap-1.5 whitespace-nowrap ${
                  active ? "text-rust" : done ? "text-ink" : "text-ink-faint"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-2 w-2 rounded-full ${
                    active ? "bg-rust" : done ? "bg-ink" : "border-hairline border bg-transparent"
                  }`}
                />
                {s.label}
              </span>
              {i < STAGES.length - 1 && (
                <span
                  aria-hidden="true"
                  className={`h-px flex-1 max-sm:hidden ${done ? "bg-ink" : "bg-hairline"}`}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Corner crosshairs, as on any printed sheet that had to be aligned on press. */
function RegistrationMarks() {
  const positions = [
    "top-0 left-0 -translate-x-1/2 -translate-y-1/2",
    "top-0 right-0 translate-x-1/2 -translate-y-1/2",
    "bottom-0 left-0 -translate-x-1/2 translate-y-1/2",
    "bottom-0 right-0 translate-x-1/2 translate-y-1/2",
  ];

  return (
    <div aria-hidden="true">
      {positions.map((position) => (
        <span key={position} className={`text-ink-faint absolute ${position}`}>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path d="M7 0v14M0 7h14" stroke="currentColor" strokeWidth="1" />
          </svg>
        </span>
      ))}
    </div>
  );
}
