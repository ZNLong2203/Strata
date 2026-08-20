"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function TeacherError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[strata:teacher]", error);
  }, [error]);

  return (
    <div className="min-h-dvh px-4 py-4 sm:px-8 sm:py-8">
      <div className="border-rule mx-auto flex min-h-[calc(100dvh-2rem)] max-w-2xl flex-col justify-center border-2 px-6 py-10 sm:px-10">
        <p className="label text-fracture">Cohort unavailable</p>
        <h1 className="display mt-4 text-2xl leading-snug font-semibold">
          Could not read the class.
        </h1>
        <p className="text-ink-mid mt-4 max-w-md text-[16px] leading-relaxed">
          This view replays every student&apos;s scan, so it needs the database. If this is a
          fresh deployment, the cohort has not been seeded yet —{" "}
          <code className="font-mono text-[14px]">npm run seed:classroom</code> loads one.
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
            Run a scan instead
          </Link>
        </div>
      </div>
    </div>
  );
}
