"use client";

import { useState } from "react";
import { SimSurface } from "./sims";

/**
 * One repair step: predict, then play, then check.
 *
 * The prediction gate is the whole pedagogical mechanism and it is twenty lines of code.
 * A simulation you can touch immediately is a toy — you fiddle, it moves, you learn
 * nothing. Committing to an answer first turns the same simulation into an experiment,
 * and being wrong on purpose is where the learning actually happens. So the slider stays
 * locked until they commit, and a wrong prediction is not punished — it is the point.
 */
export type RepairLesson = {
  simTemplate: string;
  simParams: Record<string, unknown>;
  predictAnswerIndex: number;
  /**
   * Typeset on the server. Lessons are written by a model and routinely contain fractions;
   * passing the source down would print `$\frac{1}{n}$` at a student on the screen they
   * read most carefully.
   */
  reframeHtml: string;
  predictQuestionHtml: string;
  predictOptionsHtml: string[];
  checkQuestionHtml: string;
};

type Phase = "predict" | "observe" | "check";

export function RepairStep({
  lesson,
  stepIndex,
  totalSteps,
  nodeLabel,
  grade,
  sessionId,
  stepId,
  action,
}: {
  lesson: RepairLesson;
  stepIndex: number;
  totalSteps: number;
  nodeLabel: string;
  grade: number;
  sessionId: string;
  stepId: string;
  /** Server action. Progress lives in the database so a refresh mid-repair loses nothing. */
  action: (formData: FormData) => void;
}) {
  const [phase, setPhase] = useState<Phase>("predict");
  const [predicted, setPredicted] = useState<number | null>(null);
  const [answer, setAnswer] = useState("");

  const wasWrong = predicted !== null && predicted !== lesson.predictAnswerIndex;
  const hasSim = lesson.simTemplate !== "none" && lesson.simTemplate !== "";

  return (
    <section className="flex flex-col gap-7">
      <header className="border-hairline flex items-baseline justify-between gap-4 border-b pb-2">
        <p className="label text-ink-faint">
          Step {stepIndex + 1} / {totalSteps} · Bed {String(grade).padStart(2, "0")}
        </p>
        <p className="label text-ink-faint text-right">{nodeLabel}</p>
      </header>

      <p
        className="display border-rust border-l-4 pl-5 text-xl leading-snug font-semibold text-balance"
        dangerouslySetInnerHTML={{ __html: lesson.reframeHtml }}
      />

      {/* ── Predict ─────────────────────────────────────────────── */}
      <div className="flex flex-col gap-3">
        <p
          className="text-ink-mid text-[15px]"
          dangerouslySetInnerHTML={{ __html: lesson.predictQuestionHtml }}
        />
        <div className="flex flex-col gap-2">
          {lesson.predictOptionsHtml.map((option, index) => {
            const chosen = predicted === index;
            const revealed = phase !== "predict";
            const isAnswer = index === lesson.predictAnswerIndex;

            return (
              <button
                key={option}
                type="button"
                disabled={revealed}
                onClick={() => {
                  setPredicted(index);
                  setPhase("observe");
                }}
                className={`border-2 px-4 py-3 text-left text-[15px] transition-colors ${
                  revealed && isAnswer
                    ? "border-moss bg-moss/15 text-ink"
                    : revealed && chosen
                      ? "border-fracture bg-fracture/10 text-ink-mid"
                      : revealed
                        ? "border-hairline text-ink-faint"
                        : "border-hairline bg-paper-raised text-ink-mid hover:border-rule hover:text-ink"
                }`}
              >
                <span dangerouslySetInnerHTML={{ __html: option }} />
              </button>
            );
          })}
        </div>

        {/* Choosing no simulation is a correct answer for an abstract idea, so this line
            has to know which lesson it is on. It used to say "drag it and watch where it
            breaks" every time, including on the steps with nothing to drag — a promise the
            page then failed to keep, which reads as a broken feature rather than as a
            deliberately plain step. */}
        {phase !== "predict" && (
          <p className={`text-[14px] ${wasWrong ? "text-rust" : "text-ink-faint"}`}>
            {hasSim
              ? wasWrong
                ? "That is the version worth losing. Drag it and watch where it breaks."
                : "Right — now watch why, so it stays right under pressure."
              : wasWrong
                ? "That is the version worth losing. Read the line at the top once more — it is the whole repair — then do one yourself."
                : "Right. Now do one yourself, with no options to pick from."}
          </p>
        )}
      </div>

      {/* ── Observe ─────────────────────────────────────────────── */}
      {/* Some ideas have no honest manipulative, and the author is allowed to say so. */}
      {hasSim && (
        <div className={phase === "predict" ? "pointer-events-none opacity-40" : ""}>
          <SimSurface
            template={lesson.simTemplate}
            params={lesson.simParams}
            locked={phase === "predict"}
          />
          {phase === "predict" && (
            <p className="text-ink-faint mt-2 text-[13px]">
              Locked until you commit to an answer. Guessing costs nothing; not committing
              costs the point of the exercise.
            </p>
          )}
        </div>
      )}

      {/* ── Check ───────────────────────────────────────────────── */}
      {phase !== "predict" && (
        <form action={action} className="border-rule flex flex-col gap-3 border-t pt-6">
          <input type="hidden" name="sessionId" value={sessionId} />
          <input type="hidden" name="stepId" value={stepId} />
          <p
            className="text-ink-mid text-[15px]"
            dangerouslySetInnerHTML={{ __html: lesson.checkQuestionHtml }}
          />
          <div className="flex gap-3">
            <input
              name="answer"
              value={answer}
              onChange={(event) => setAnswer(event.target.value)}
              placeholder="your answer"
              className="border-hairline bg-paper-raised text-ink placeholder:text-ink-faint focus:border-rule flex-1 border-2 px-4 py-3 font-mono text-[15px] outline-none transition-colors"
            />
            <button
              type="submit"
              disabled={answer.trim() === ""}
              className="display border-rule bg-rule text-paper hover:bg-moss border-2 px-6 py-3 text-sm font-bold tracking-wide uppercase transition-colors disabled:border-hairline disabled:bg-transparent disabled:text-ink-faint disabled:cursor-not-allowed"
            >
              {stepIndex + 1 === totalSteps ? "Seal it" : "Next layer"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
