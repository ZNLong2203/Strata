"use client";

import Link from "next/link";
import { useEffect } from "react";

/**
 * The last line of defence.
 *
 * Most of what can fail here is content authoring — a model call that times out, a lesson
 * that will not validate. Those are caught where they happen and fall back to seeded
 * content. This catches everything else, and it exists because a blank white screen in
 * front of someone who was told sixty seconds ago that their foundation broke five years
 * ago is the worst possible failure mode.
 */
export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[strata]", error);
  }, [error]);

  return (
    <div className="min-h-dvh px-4 py-4 sm:px-8 sm:py-8">
      <div className="border-rule mx-auto flex min-h-[calc(100dvh-2rem)] max-w-2xl flex-col justify-center border-2 px-6 py-10 sm:px-10">
        <p className="label text-fracture">Sheet damaged</p>
        <h1 className="display mt-4 text-2xl leading-snug font-semibold">
          Something broke on our side, not yours.
        </h1>
        <p className="text-ink-mid mt-4 max-w-md text-[16px]">
          Your scan is stored — it is rebuilt from your answers each time, so nothing was
          lost. Try again, and if it keeps failing, start a fresh scan.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-5">
          <button
            type="button"
            onClick={reset}
            className="display border-rule bg-rule text-paper hover:bg-rust border-2 px-7 py-3 text-sm font-bold tracking-wide uppercase transition-colors"
          >
            Try again
          </button>
          <Link href="/scan" className="label text-ink-faint hover:text-ink transition-colors">
            Start a fresh scan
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
