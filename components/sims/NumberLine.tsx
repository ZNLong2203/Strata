"use client";

import { useState } from "react";

/**
 * A point you drag, and what an operation does to it.
 *
 * Negation, absolute value and reciprocal all have a version that works for a while on
 * positive whole numbers and then quietly stops. Showing input and output on the *same*
 * line, with an arrow between them, is what makes the failure visible: the arrow crosses
 * zero, or collapses toward it, exactly where the student's rule said it would not.
 */
export type NumberLineParams = {
  min: number;
  max: number;
  start: number;
  expression: "value" | "abs" | "negate" | "reciprocal";
};

const APPLY: Record<NumberLineParams["expression"], (x: number) => number> = {
  value: (x) => x,
  abs: (x) => Math.abs(x),
  negate: (x) => -x,
  reciprocal: (x) => (x === 0 ? Number.NaN : 1 / x),
};

const LABEL: Record<NumberLineParams["expression"], (x: string) => string> = {
  value: (x) => x,
  abs: (x) => `|${x}|`,
  negate: (x) => `−(${x})`,
  reciprocal: (x) => `1 / ${x}`,
};

export function NumberLine({
  min,
  max,
  start,
  expression,
  locked,
}: NumberLineParams & { locked?: boolean }) {
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  const [value, setValue] = useState(Math.max(lo, Math.min(hi, start)));

  const result = APPLY[expression](value);
  const defined = Number.isFinite(result);
  const pct = (n: number) => ((n - lo) / (hi - lo)) * 100;

  const ticks = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).filter(
    (t) => (hi - lo <= 12 ? true : t % Math.ceil((hi - lo) / 10) === 0),
  );

  return (
    <div className="border-rule bg-paper-raised flex flex-col gap-6 border-2 p-5">
      <div className="flex items-baseline gap-5 font-mono">
        <span className="text-rust display text-2xl font-bold tabular-nums">
          {LABEL[expression](String(value))}
        </span>
        <span className="text-ink-faint label">=</span>
        <span
          className={`text-2xl tabular-nums ${defined ? "text-moss display font-bold" : "text-fracture display font-bold"}`}
        >
          {defined ? format(result) : "undefined"}
        </span>
      </div>

      <div className="relative h-20">
        <div className="bg-ink absolute top-10 right-0 left-0 h-px" />

        {ticks.map((tick) => (
          <div key={tick} className="absolute top-10" style={{ left: `${pct(tick)}%` }}>
            <div className="bg-ink h-2 w-px -translate-x-1/2" />
            <span
              className={`absolute top-3 left-0 -translate-x-1/2 font-mono text-[10px] tabular-nums ${
                tick === 0 ? "text-ink font-bold" : "text-ink-faint"
              }`}
            >
              {tick}
            </span>
          </div>
        ))}

        {/* The arrow is the point: where it lands, and whether it crossed zero. */}
        {defined && result >= lo && result <= hi && (
          <div
            className="bg-moss absolute top-[38.5px] h-[2px] transition-all duration-200"
            style={{
              left: `${Math.min(pct(value), pct(result))}%`,
              width: `${Math.abs(pct(result) - pct(value))}%`,
            }}
          />
        )}

        <div
          className="absolute top-10 transition-all duration-150"
          style={{ left: `${pct(value)}%` }}
        >
          <div className="bg-rust border-rule h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2" />
        </div>

        {defined && result >= lo && result <= hi && (
          <div
            className="absolute top-10 transition-all duration-200"
            style={{ left: `${pct(result)}%` }}
          >
            <div className="bg-moss border-rule h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2" />
          </div>
        )}
      </div>

      <label className="flex items-center gap-4">
        <span className="label text-ink-faint w-24 shrink-0">drag the point</span>
        <input
          type="range"
          min={lo}
          max={hi}
          step={1}
          value={value}
          disabled={locked}
          onChange={(event) => setValue(Number(event.target.value))}
          className="h-4 flex-1 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Point on the number line"
        />
        <span className="text-ink w-8 text-right font-mono text-sm font-bold tabular-nums">{value}</span>
      </label>
    </div>
  );
}

const format = (value: number): string =>
  Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0+$/, "");
