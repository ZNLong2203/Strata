"use client";

import { useMemo, useState } from "react";

/**
 * Step a recursive call through a visible stack.
 *
 * The misconception this exists to kill is "there is one copy of n, and the inner call
 * overwrites it". You cannot argue someone out of that; you have to show them four frames
 * on screen at once, each with its own n, none of them changing. The unwind matters as
 * much as the descent — that is where "the recursive call returns a value that the outer
 * call then uses" stops being a sentence and becomes a thing they watched happen.
 */
export type StackFramesParams = { fn: string; arg: number; depthLimit: number };

type Frame = { n: number; returned?: number };

export function StackFrames({ fn, arg, depthLimit, locked }: StackFramesParams & { locked?: boolean }) {
  const start = Math.max(0, Math.min(arg, depthLimit));

  // The whole execution, precomputed: push down to the base case, then unwind summing.
  const timeline = useMemo(() => {
    const steps: { frames: Frame[]; note: string }[] = [];
    const frames: Frame[] = [];

    for (let n = start; n >= 0; n--) {
      frames.push({ n });
      steps.push({
        frames: frames.map((f) => ({ ...f })),
        note: n === 0
          ? `${fn}(0) hits the base case — it returns without calling anything`
          : `${fn}(${n}) calls ${fn}(${n - 1}) and pauses, holding its own n = ${n}`,
      });
    }

    let carried = 0;
    for (let i = frames.length - 1; i >= 0; i--) {
      const frame = frames[i]!;
      carried = frame.n === 0 ? 0 : carried + frame.n;
      frame.returned = carried;
      const popped = frames.slice(0, i + 1).map((f) => ({ ...f }));
      steps.push({
        frames: popped,
        note: frame.n === 0
          ? `${fn}(0) returns 0`
          : `${fn}(${frame.n}) resumes with its own n = ${frame.n}, adds it, returns ${carried}`,
      });
    }

    return steps;
  }, [fn, start]);

  const [index, setIndex] = useState(0);
  const step = timeline[Math.min(index, timeline.length - 1)]!;
  const atEnd = index >= timeline.length - 1;

  return (
    <div className="border-hairline bg-void/40 flex flex-col gap-5 rounded-sm border p-5">
      <div className="flex items-baseline justify-between gap-4">
        <code className="text-drill font-mono text-sm">
          {fn}({start})
        </code>
        <span className="text-ink-faint font-mono text-[11px]">
          {step.frames.length} frame{step.frames.length === 1 ? "" : "s"} on the stack
        </span>
      </div>

      <ol className="flex flex-col-reverse gap-1.5">
        {step.frames.map((frame, depth) => (
          <li
            key={`${frame.n}-${depth}`}
            className={`flex items-center justify-between rounded-sm border px-3 py-2 font-mono text-[13px] transition-colors ${
              frame.returned !== undefined
                ? "border-healed/40 bg-healed/5 text-ink-muted"
                : depth === step.frames.length - 1
                  ? "border-drill bg-drill/10 text-ink"
                  : "border-hairline bg-panel text-ink-muted"
            }`}
            style={{ marginLeft: `${depth * 12}px` }}
          >
            <span>
              {fn}(n = <span className="text-drill">{frame.n}</span>)
            </span>
            <span className={frame.returned !== undefined ? "text-healed" : "text-ink-faint"}>
              {frame.returned !== undefined ? `→ ${frame.returned}` : "waiting"}
            </span>
          </li>
        ))}
      </ol>

      <p className="text-ink-muted min-h-[2.5rem] text-sm">{step.note}</p>

      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={locked || index === 0}
          onClick={() => setIndex((i) => Math.max(0, i - 1))}
          className="border-hairline text-ink-muted hover:border-uncertain hover:text-ink rounded-sm border px-3 py-1.5 font-mono text-xs transition-colors disabled:opacity-25"
        >
          ← back
        </button>
        <button
          type="button"
          disabled={locked || atEnd}
          onClick={() => setIndex((i) => Math.min(timeline.length - 1, i + 1))}
          className="bg-drill text-void rounded-sm px-4 py-1.5 font-mono text-xs font-semibold transition-opacity disabled:opacity-25"
        >
          step →
        </button>
        <span className="text-ink-faint font-mono text-[11px] tabular-nums">
          {index + 1} / {timeline.length}
        </span>
        {atEnd && (
          <span className="text-healed font-mono text-[11px]">
            every n survived its own call
          </span>
        )}
      </div>
    </div>
  );
}
