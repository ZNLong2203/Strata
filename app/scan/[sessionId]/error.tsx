"use client";

import Link from "next/link";
import { useEffect } from "react";

/**
 * A failure inside a run, answered with the specific reassurance that matters here.
 *
 * The generic boundary says "something broke". This one can say what happened to their
 * work: nothing, because a scan is replayed from its stored answers rather than held in
 * memory. Retrying rebuilds the same state, and that is worth knowing before they decide
 * whether to start over and lose six questions.
 */
export default function ScanError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[strata:scan]", error);
  }, [error]);

  return (
    <div className="min-h-dvh px-4 py-4 sm:px-8 sm:py-8">
      <div className="border-rule mx-auto flex min-h-[calc(100dvh-2rem)] max-w-2xl flex-col justify-center border-2 px-6 py-10 sm:px-10">
        <p className="label text-fracture">Scan interrupted</p>
        <h1 className="display mt-4 text-2xl leading-snug font-semibold">
          Your answers are safe.
        </h1>
        <p className="text-ink-mid mt-4 max-w-md text-[16px] leading-relaxed">
          This scan is rebuilt from your answers every time it loads, not held in memory —
          so nothing you have done is lost. Try again and it will pick up exactly where it
          was.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-5">
          <button
            type="button"
            onClick={reset}
            className="display border-rule bg-rule text-paper hover:bg-rust border-2 px-7 py-3 text-sm font-bold tracking-wide uppercase transition-colors"
          >
            Carry on
          </button>
          <Link href="/scan" className="label text-ink-faint hover:text-ink transition-colors">
            Start a different question
          </Link>
        </div>

        {error.digest && (
          <p className="label text-ink-faint border-hairline mt-8 border-t pt-4">
            Reference {error.digest}
          </p>
        )}
      </div>
    </div>
  );
}
