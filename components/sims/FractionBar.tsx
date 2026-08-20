"use client";

import { useState } from "react";

/**
 * Three cookies shared between four people.
 *
 * The two readings of 3/4 are drawn at the same time, from the same object: three whole
 * bars each cut into four, with one person's share lit across all three. "Three pieces"
 * and "three divided by four" turn out to be the same picture, which is the sentence the
 * student has been failing to believe. Dragging the number of sharers is what makes it
 * land — the bar re-cuts, and the value moves with it.
 */
export type FractionBarParams = {
  numerator: number;
  sharersInitial: number;
  sharersMax: number;
  unit: string;
};

export function FractionBar({
  numerator,
  sharersInitial,
  sharersMax,
  unit,
  locked,
}: FractionBarParams & { locked?: boolean }) {
  const max = Math.max(2, Math.min(12, Math.round(sharersMax)));
  const [sharers, setSharers] = useState(
    Math.max(1, Math.min(max, Math.round(sharersInitial))),
  );

  const whole = Math.max(1, Math.round(numerator));
  const share = whole / sharers;

  return (
    <div className="border-hairline bg-void/40 flex flex-col gap-5 rounded-sm border p-5">
      <div className="flex items-baseline gap-6 font-mono">
        <span className="text-drill text-2xl tabular-nums">
          {whole}/{sharers}
        </span>
        <span className="text-ink-faint text-sm">is</span>
        <span className="text-drill text-2xl tabular-nums">
          {whole} ÷ {sharers}
        </span>
        <span className="text-ink-faint text-sm">=</span>
        <span className="text-healed text-2xl tabular-nums">{format(share)}</span>
      </div>

      <div className="flex flex-col gap-2">
        {Array.from({ length: whole }, (_, barIndex) => (
          <div key={barIndex} className="flex gap-[2px]" aria-hidden="true">
            {Array.from({ length: sharers }, (_, sliceIndex) => (
              <div
                key={sliceIndex}
                className={`h-7 flex-1 rounded-[1px] transition-colors duration-200 ${
                  // One person takes one slice out of every bar — that is the division.
                  sliceIndex === 0 ? "bg-drill" : "bg-raised"
                }`}
              />
            ))}
          </div>
        ))}
      </div>

      <p className="text-ink-muted text-sm">
        {whole} {unit} shared between {sharers}. The lit slices are{" "}
        <span className="text-drill">one person&apos;s share</span> — {whole} pieces, each a{" "}
        {ordinal(sharers)}, which is {format(share)} of a {unit.replace(/s$/, "")}.
      </p>

      <label className="flex items-center gap-4">
        <span className="text-ink-faint w-24 shrink-0 font-mono text-[11px]">
          sharing between
        </span>
        <input
          type="range"
          min={1}
          max={max}
          value={sharers}
          disabled={locked}
          onChange={(event) => setSharers(Number(event.target.value))}
          className="accent-drill h-1 flex-1 cursor-grab disabled:cursor-not-allowed disabled:opacity-30"
          aria-label="Number of people sharing"
        />
        <span className="text-ink w-8 text-right font-mono text-sm tabular-nums">
          {sharers}
        </span>
      </label>
    </div>
  );
}

const format = (value: number): string =>
  Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0$/, "");

const ORDINALS = ["", "whole", "half", "third", "quarter", "fifth", "sixth", "seventh",
  "eighth", "ninth", "tenth", "eleventh", "twelfth"];
const ordinal = (n: number): string => ORDINALS[n] ?? `1/${n}`;
