"use client";

import { useState } from "react";

/**
 * Names on the left, values on the right, arrows in between.
 *
 * The box model survives an entire first course because nothing ever contradicts it. What
 * contradicts it is pointing two names at one value and watching both change — a box
 * cannot do that. So the interaction is deliberately narrow: click a name, click a value,
 * and see the arrow move. Nothing is stored anywhere; the name simply points somewhere new.
 */
export type NameBindingParams = { names: string[]; values: string[] };

export function NameBinding({ names, values, locked }: NameBindingParams & { locked?: boolean }) {
  const safeNames = names.length > 0 ? names.slice(0, 4) : ["a", "b"];
  const safeValues = values.length > 0 ? values.slice(0, 4) : ["[1, 2, 3]", "42"];

  const [bindings, setBindings] = useState<Record<string, number>>(
    Object.fromEntries(safeNames.map((name, i) => [name, Math.min(i, safeValues.length - 1)])),
  );
  const [picked, setPicked] = useState<string | null>(null);

  const shared = Object.values(bindings).reduce<Record<number, number>>((acc, index) => {
    acc[index] = (acc[index] ?? 0) + 1;
    return acc;
  }, {});
  const anyShared = Object.values(shared).some((count) => count > 1);

  return (
    <div className="border-hairline bg-void/40 flex flex-col gap-5 rounded-sm border p-5">
      <p className="text-ink-faint font-mono text-[11px]">
        {picked ? `now click where “${picked}” should point` : "click a name, then a value"}
      </p>

      <div className="grid grid-cols-[1fr_2rem_1fr] items-center gap-y-2.5">
        {safeNames.map((name) => {
          const target = bindings[name] ?? 0;
          return (
            <div key={name} className="contents">
              <button
                type="button"
                disabled={locked}
                onClick={() => setPicked(name)}
                className={`rounded-sm border px-3 py-2 text-right font-mono text-[13px] transition-colors ${
                  picked === name
                    ? "border-drill bg-drill/10 text-ink"
                    : "border-hairline bg-panel text-ink-muted hover:border-uncertain hover:text-ink"
                }`}
              >
                {name}
              </button>
              <span
                className={`text-center font-mono text-sm ${
                  (shared[target] ?? 0) > 1 ? "text-healed" : "text-ink-faint"
                }`}
                aria-hidden="true"
              >
                →
              </span>
              <span className="text-ink-faint font-mono text-[11px]">
                {safeValues[target] ?? "—"}
              </span>
            </div>
          );
        })}
      </div>

      <div className="border-hairline flex flex-col gap-2 border-t pt-4">
        {safeValues.map((value, index) => (
          <button
            key={value}
            type="button"
            disabled={locked || picked === null}
            onClick={() => {
              if (picked === null) return;
              setBindings((current) => ({ ...current, [picked]: index }));
              setPicked(null);
            }}
            className={`rounded-sm border px-3 py-2 text-left font-mono text-[13px] transition-colors ${
              (shared[index] ?? 0) > 1
                ? "border-healed bg-healed/5 text-ink"
                : "border-hairline bg-panel text-ink-muted"
            } ${picked !== null && !locked ? "hover:border-drill hover:text-ink" : ""}`}
          >
            {value}
            {(shared[index] ?? 0) > 1 && (
              <span className="text-healed ml-3 font-sans text-[11px]">
                {shared[index]} names point here
              </span>
            )}
          </button>
        ))}
      </div>

      <p className="text-ink-muted text-sm">
        {anyShared
          ? "Two names, one value. A box cannot be in two places — a name pointing at something can."
          : "Point two names at the same value and see what a box model cannot explain."}
      </p>
    </div>
  );
}
