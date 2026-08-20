"use client";

import { useEffect, useRef, useState } from "react";
import { RockDust } from "./RockDust";

/**
 * The core log.
 *
 * Design rule #1 for this product: hide the tree, show the drill. The learner never sees
 * the prerequisite graph — they see one question and a column filling in beneath them,
 * labelled by grade, so "this is about something from years ago" arrives without a word of
 * explanation.
 *
 * Drawn the way a real core log is drawn, because that convention already carries the
 * meaning: beds you have drilled through are logged and filled with their stratigraphic
 * colour, beds you have not reached are still blank paper, and the column reads recent at
 * the top to ancient at the bottom. Nothing here needs a legend.
 */

export type Visited = { grade: number; correct: boolean };

export type DrillGaugeProps = {
  grades: number[];
  currentGrade: number | null;
  visited: Visited[];
  phase: "drilling" | "found" | "healing";
  fractureGrade?: number;
  className?: string;
};

type BedState = "logged" | "shaky" | "bit" | "unlogged" | "fracture" | "sealed";

function bedState(
  grade: number,
  { currentGrade, visited, phase, fractureGrade }: DrillGaugeProps,
): BedState {
  if (phase !== "drilling" && fractureGrade === grade) {
    return phase === "healing" ? "sealed" : "fracture";
  }
  if (grade === currentGrade) return "bit";

  const here = visited.filter((v) => v.grade === grade);
  if (here.length > 0) return here.some((v) => v.correct) ? "logged" : "shaky";

  if (currentGrade !== null && grade > currentGrade) return "logged";
  return "unlogged";
}

const BED_FILL: Record<number, string> = {
  12: "bg-bed-12", 11: "bg-bed-11", 10: "bg-bed-10", 9: "bg-bed-9",
  8: "bg-bed-8", 7: "bg-bed-7", 6: "bg-bed-6", 5: "bg-bed-5", 4: "bg-bed-4",
};

export function DrillGauge(props: DrillGaugeProps) {
  const { grades, currentGrade, phase, fractureGrade, className } = props;
  const [burst, setBurst] = useState(0);
  const [shudder, setShudder] = useState(false);
  const previous = useRef(currentGrade);

  useEffect(() => {
    if (currentGrade === null || currentGrade === previous.current) return;
    const descended = previous.current === null || currentGrade < previous.current;
    previous.current = currentGrade;
    if (!descended) return;

    setBurst((n) => n + 1);
    setShudder(true);
    const timer = setTimeout(() => setShudder(false), 550);
    return () => clearTimeout(timer);
  }, [currentGrade]);

  const readout = phase === "drilling" ? currentGrade : (fractureGrade ?? currentGrade);

  return (
    <figure
      className={`border-rule bg-paper-raised relative m-0 border-2 p-3 select-none ${className ?? ""}`}
      aria-label={
        phase === "drilling"
          ? `Drilling at grade ${currentGrade ?? "unknown"}`
          : `Fracture at grade ${fractureGrade ?? "unknown"}`
      }
    >
      <RockDust trigger={burst} className="pointer-events-none absolute inset-0 h-full w-full" />

      <figcaption className="label text-ink-faint border-rule mb-0 flex items-baseline justify-between border-b pb-1.5">
        <span>Core log</span>
        <span className="text-ink-faint/70">{grades.length} beds</span>
      </figcaption>

      <ol className={`border-rule mt-2.5 border-2 ${shudder ? "shudder" : ""}`}>
        {grades.map((grade) => {
          const state = bedState(grade, props);
          const drilled = state !== "unlogged";

          return (
            <li
              key={grade}
              className={`border-rule relative flex h-9 items-center gap-2 px-2 not-first:border-t transition-colors duration-500 ${
                drilled ? `${BED_FILL[grade] ?? "bg-bed-8"} grain` : "bg-paper-raised"
              }`}
            >
              {/*
                The bed label sits in a paper chip rather than directly on the bed. Deep
                beds are dark enough that even near-black type falls under 4.5:1 on them,
                and it is also how a real sheet tags a bed — a boxed symbol in the margin,
                readable whatever the unit is coloured.
              */}
              <span
                className={`border-rule bg-paper flex h-5 w-6 shrink-0 items-center justify-center border font-mono text-[10px] tabular-nums ${
                  state === "bit" || state === "fracture" ? "text-ink font-bold" : "text-ink-mid"
                }`}
              >
                {String(grade).padStart(2, "0")}
              </span>

              {/* Unlogged rock stays blank paper; drilled rock carries its bed pattern. */}
              <span className="flex-1" />

              {state === "shaky" && (
                <span className="halftone-dense absolute inset-0" aria-hidden="true" />
              )}

              {state === "fracture" && <FractureLine />}
              {state === "sealed" && (
                <span className="text-healed font-mono text-[13px] font-bold" aria-hidden="true">
                  ✓
                </span>
              )}

              {state === "bit" && (
                <span
                  className="text-rust pulse absolute -left-[9px] font-mono text-[13px]"
                  aria-hidden="true"
                >
                  ▶
                </span>
              )}
            </li>
          );
        })}
      </ol>

      <div className="border-rule mt-2.5 border-t pt-2.5">
        <p className={`numeral ${phase === "drilling" ? "text-ink" : "text-fracture"}`}>
          {readout === null ? "––" : String(readout).padStart(2, "0")}
        </p>
        <p className="label text-ink-faint mt-1.5">
          {phase === "drilling"
            ? "Grade · drilling"
            : phase === "healing"
              ? "Grade · sealing"
              : "Grade · fracture"}
        </p>
      </div>
    </figure>
  );
}

/** A fracture drawn the way a survey sheet draws one: a red break across the bed. */
function FractureLine() {
  return (
    <span className="pointer-events-none absolute inset-0 flex items-center" aria-hidden="true">
      <svg width="100%" height="10" viewBox="0 0 100 10" preserveAspectRatio="none">
        <path
          d="M0 5 L18 2 L34 8 L52 1 L68 7 L84 3 L100 6"
          stroke="var(--color-fracture)"
          strokeWidth="2"
          fill="none"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </span>
  );
}
