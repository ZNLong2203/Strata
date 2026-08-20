import { Sheet, type Stage } from "./Sheet";

/**
 * A wait that says what it is waiting for.
 *
 * Every one of these replaces a blank page, and blank is the worst thing to show someone
 * mid-diagnosis: they cannot tell a slow database from a broken product, so they refresh,
 * or they leave. Naming the work also sets an expectation — "writing lessons against the
 * idea you revealed" is a different four seconds from an unexplained spinner.
 */
export function Waiting({
  stage,
  eyebrow,
  title,
  detail,
  lines = 3,
}: {
  stage?: Stage;
  eyebrow: string;
  title: string;
  detail?: string;
  /** Skeleton rows, sized to roughly match what is about to appear. */
  lines?: number;
}) {
  return (
    <Sheet stage={stage} sheetRef="Working">
      <p className="label text-rust">{eyebrow}</p>
      <h1 className="display mt-4 text-2xl leading-snug font-semibold">{title}</h1>
      {detail && <p className="text-ink-mid mt-4 max-w-md text-[16px] leading-relaxed">{detail}</p>}

      <div className="border-rule mt-8 h-2.5 w-full max-w-xs border-2" role="status" aria-live="polite">
        <span className="sr-only">{title}</span>
        <div className="bg-rust halftone-dense h-full w-1/3 animate-pulse" />
      </div>

      <div className="mt-8 flex max-w-lg flex-col gap-2.5" aria-hidden="true">
        {Array.from({ length: lines }, (_, i) => (
          <div
            key={i}
            className="bg-paper-deep h-3.5 animate-pulse"
            style={{ width: `${88 - i * 17}%`, animationDelay: `${i * 120}ms` }}
          />
        ))}
      </div>
    </Sheet>
  );
}
