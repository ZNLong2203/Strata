"use client";

import { useEffect, useRef, useState } from "react";
import { RockDust } from "./RockDust";

/**
 * The depth gauge — and the one screen element that carries the whole idea.
 *
 * Design rule #1 for this product: hide the tree, show the drill. The learner never sees
 * the prerequisite graph. They see one question and a number going down, labelled by
 * grade, so "this is about something from years ago" arrives without a word of
 * explanation. Rendering the real 60-node DAG here would look technical and teach nothing.
 */

export type Visited = { grade: number; correct: boolean };

export type DrillGaugeProps = {
  /** Every grade in the graph, deepest last. */
  grades: number[];
  /** Where the drill is now — null once the scan has stopped. */
  currentGrade: number | null;
  visited: Visited[];
  phase: "drilling" | "found" | "healing";
  fractureGrade?: number;
  className?: string;
};

type RowState = "cleared" | "shaky" | "current" | "pending" | "fracture" | "healed";

function rowState(
  grade: number,
  { currentGrade, visited, phase, fractureGrade }: DrillGaugeProps,
): RowState {
  if (phase !== "drilling" && fractureGrade === grade) {
    return phase === "healing" ? "healed" : "fracture";
  }
  if (grade === currentGrade) return "current";

  const here = visited.filter((v) => v.grade === grade);
  if (here.length > 0) return here.some((v) => v.correct) ? "cleared" : "shaky";

  // Anything above where the drill has reached has been passed through; anything below
  // is still untouched rock.
  if (currentGrade !== null && grade > currentGrade) return "cleared";
  return "pending";
}

const BAR: Record<RowState, string> = {
  cleared: "bg-healed/35",
  shaky: "bg-fracture-dim/60",
  current: "bg-drill pulse",
  pending: "bg-hairline/50",
  fracture: "bg-fracture",
  healed: "bg-healed",
};

const LABEL: Record<RowState, string> = {
  cleared: "text-ink-faint",
  shaky: "text-fracture-dim",
  current: "text-drill",
  pending: "text-ink-faint/50",
  fracture: "text-fracture",
  healed: "text-healed",
};

export function DrillGauge(props: DrillGaugeProps) {
  const { grades, currentGrade, phase, fractureGrade, className } = props;
  const [burst, setBurst] = useState(0);
  const previousGrade = useRef(currentGrade);
  const [shudder, setShudder] = useState(false);

  useEffect(() => {
    if (currentGrade === null || currentGrade === previousGrade.current) return;
    const descended = previousGrade.current === null || currentGrade < previousGrade.current;
    previousGrade.current = currentGrade;
    if (!descended) return;

    setBurst((n) => n + 1);
    setShudder(true);
    const timer = setTimeout(() => setShudder(false), 600);
    return () => clearTimeout(timer);
  }, [currentGrade]);

  const readout = phase === "drilling" ? currentGrade : (fractureGrade ?? currentGrade);

  return (
    <aside
      className={`relative select-none ${className ?? ""}`}
      aria-label={
        phase === "drilling"
          ? `Drilling at grade ${currentGrade ?? "—"}`
          : `Fracture found at grade ${fractureGrade ?? "—"}`
      }
    >
      <RockDust
        trigger={burst}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      <p className="eyebrow text-ink-faint mb-3">Depth</p>

      <ol className={`space-y-0 ${shudder ? "shudder" : ""}`}>
        {grades.map((grade) => {
          const state = rowState(grade, props);
          return (
            <li key={grade} className="flex h-7 items-center gap-3">
              <span
                className={`font-mono text-[11px] tabular-nums w-11 text-right transition-colors duration-300 ${LABEL[state]}`}
              >
                Gr {grade}
              </span>
              <span
                className={`h-[6px] flex-1 rounded-[1px] transition-all duration-500 ${BAR[state]} ${
                  state === "pending" ? "opacity-40" : ""
                }`}
              />
              {state === "current" && (
                <span className="text-drill font-mono text-[10px]" aria-hidden="true">
                  ◀
                </span>
              )}
              {state === "fracture" && (
                <span className="text-fracture font-mono text-[10px]" aria-hidden="true">
                  ✗
                </span>
              )}
            </li>
          );
        })}
      </ol>

      <div className="border-hairline mt-4 border-t pt-4">
        <p
          className={`depth-numeral transition-colors duration-500 ${
            phase === "drilling" ? "text-drill" : "text-fracture"
          }`}
        >
          {readout ?? "—"}
        </p>
        <p className="eyebrow text-ink-faint mt-1">
          {phase === "drilling" ? "Grade · drilling" : "Grade · fracture"}
        </p>
      </div>
    </aside>
  );
}
