"use client";

import { FractionBar, type FractionBarParams } from "./FractionBar";
import { NumberLine, type NumberLineParams } from "./NumberLine";
import type { SimKey } from "@/lib/sims/catalogue";

/**
 * Map a chosen simulation key onto a real component, coercing whatever the model put in
 * `simParams` into the shape that component needs.
 *
 * The coercion is not defensive clutter. Parameters arrive as free-form JSON, and a
 * `sharersMax` of "eight" or a missing `min` renders an empty box in the middle of a
 * repair step — which is worse than no simulation at all, because the student is sitting
 * there having just been told their foundation broke. Every field gets a sane default.
 */
export function SimSurface({
  template,
  params,
  locked,
}: {
  template: string;
  params: Record<string, unknown>;
  locked?: boolean;
}) {
  switch (template as SimKey) {
    case "fraction-bar":
      return <FractionBar {...coerceFraction(params)} locked={locked} />;
    case "number-line":
      return <NumberLine {...coerceNumberLine(params)} locked={locked} />;
    case "none":
      return null;
    default:
      return <Unbuilt template={template} />;
  }
}

function coerceFraction(p: Record<string, unknown>): FractionBarParams {
  return {
    numerator: num(p.numerator, 3, 1, 12),
    sharersInitial: num(p.sharersInitial, 4, 1, 12),
    sharersMax: num(p.sharersMax, 8, 2, 12),
    unit: typeof p.unit === "string" && p.unit.trim() !== "" ? p.unit : "wholes",
  };
}

function coerceNumberLine(p: Record<string, unknown>): NumberLineParams {
  const expression = p.expression;
  return {
    min: num(p.min, -10, -100, 100),
    max: num(p.max, 10, -100, 100),
    start: num(p.start, 3, -100, 100),
    expression:
      expression === "abs" || expression === "negate" || expression === "reciprocal"
        ? expression
        : "value",
  };
}

const num = (value: unknown, fallback: number, lo: number, hi: number): number => {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(lo, Math.min(hi, Math.round(parsed)));
};

/**
 * A simulation the catalogue advertises but this build does not ship yet. Says so plainly
 * rather than rendering a blank frame — an honest gap reads better than a broken feature.
 */
function Unbuilt({ template }: { template: string }) {
  return (
    <div className="border-hairline bg-void/40 rounded-sm border border-dashed p-5">
      <p className="text-ink-faint font-mono text-[11px]">{template}</p>
      <p className="text-ink-muted mt-2 text-sm">
        This simulation is not built yet — read the reframe above and answer the check.
      </p>
    </div>
  );
}
