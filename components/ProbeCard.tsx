"use client";

import { useEffect, useRef, useState } from "react";
import type { PresentableProbe } from "@/lib/probes";

/**
 * One question. Full width. Nothing else on screen competing with it.
 *
 * Two decisions worth naming, both deliberate and both easy to get wrong:
 *
 * No right/wrong feedback after an answer. The moment a learner sees a tick or a cross
 * they switch into taking-a-test mode and start optimising their score. We want them in
 * being-diagnosed mode, where a wrong answer costs nothing and therefore carries honest
 * information.
 *
 * The progress label reads "question 3 of ~5", and the tilde does real work: it says the
 * system is deciding as it goes rather than walking a fixed list. Which is true — the next
 * question depends entirely on this answer.
 */
export function ProbeCard({
  probe,
  sessionId,
  asked,
  estimate,
  action,
  undoAction,
}: {
  probe: PresentableProbe;
  sessionId: string;
  asked: number;
  estimate: number;
  action: (formData: FormData) => void;
  /** Available once there is something to take back. */
  undoAction: (formData: FormData) => void;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const shownAt = useRef(Date.now());
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    shownAt.current = Date.now();
    setSelected(null);
    setText("");
    setSubmitting(false);
  }, [probe.id]);

  // Number keys pick an option. A diagnostic that takes eight questions should not also
  // require eight round trips to the mouse.
  useEffect(() => {
    if (probe.format !== "mcq") return;
    const onKey = (event: KeyboardEvent) => {
      const index = Number(event.key) - 1;
      const choice = probe.choices?.[index];
      if (choice && !Number.isNaN(index)) setSelected(choice.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [probe]);

  const disabled = submitting || (probe.format === "mcq" ? selected === null : text.trim() === "");

  /**
   * Saying so beats guessing, and the engine treats it that way: a declared "I don't know"
   * carries a guess rate near zero, where a wrong multiple-choice answer is consistent with
   * a quarter-chance guess that missed. Without this the only honest option is to guess,
   * which puts noise into the one place the diagnosis cannot afford it.
   */
  const answerUnsure = () => {
    setSelected("__unsure__");
    setSubmitting(true);
    requestAnimationFrame(() => formRef.current?.requestSubmit());
  };

  return (
    <form
      ref={formRef}
      action={action}
      onSubmit={() => setSubmitting(true)}
      className="flex w-full max-w-xl flex-col gap-7"
    >
      <input type="hidden" name="sessionId" value={sessionId} />
      <input type="hidden" name="probeId" value={probe.id} />
      <input type="hidden" name="nodeId" value={probe.nodeId} />
      <input
        type="hidden"
        name="answer"
        value={selected === "__unsure__" ? "__unsure__" : probe.format === "mcq" ? (selected ?? "") : text}
      />
      <LatencyField shownAt={shownAt} />

      <p className="label text-ink-faint">
        Question {asked + 1} of ~{estimate}
      </p>

      {/* Typeset on the server; KaTeX never ships to the browser. */}
      <h1
        className="display text-[1.6rem] leading-[1.25] font-semibold sm:text-[2rem]"
        dangerouslySetInnerHTML={{ __html: probe.promptHtml }}
      />

      {/* The thing the question is about, when there is one. A question that mentions a
          function has to show the function, or two students picture two different ones. */}
      {probe.code && (
        <pre className="border-rule bg-paper-raised overflow-x-auto border-l-4 px-4 py-3 font-mono text-[13.5px] leading-relaxed">
          <code>{probe.code}</code>
        </pre>
      )}

      {probe.format === "mcq" ? (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {probe.choices?.map((choice, index) => {
            const active = selected === choice.id;
            return (
              <button
                key={choice.id}
                type="button"
                onClick={() => setSelected(choice.id)}
                aria-pressed={active}
                className={`group flex items-start gap-3 border-2 px-4 py-3.5 text-left transition-colors duration-150 ${
                  active
                    ? "border-rule bg-ochre/25 text-ink"
                    : "border-hairline bg-paper-raised text-ink-mid hover:border-rule hover:text-ink"
                }`}
              >
                <span
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border font-mono text-[10px] font-bold transition-colors ${
                    active ? "border-rule bg-rule text-paper" : "border-hairline text-ink-faint"
                  }`}
                >
                  {index + 1}
                </span>
                <span
                  className="text-[15px] leading-snug"
                  dangerouslySetInnerHTML={{ __html: choice.html }}
                />
              </button>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <input
            autoFocus
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="one word or one number"
            className="border-hairline bg-paper-raised text-ink placeholder:text-ink-faint focus:border-rule w-full border-2 px-4 py-3.5 font-mono text-[15px] outline-none transition-colors"
          />
          <p className="text-ink-faint text-[13px]">
            Typed, not chosen — there is nothing to guess between.
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-5">
        <button
          type="submit"
          disabled={disabled}
          className="display border-rule bg-rule text-paper hover:bg-rust w-fit border-2 px-7 py-2.5 text-sm font-bold tracking-wide uppercase transition-colors disabled:border-hairline disabled:bg-transparent disabled:text-ink-faint disabled:cursor-not-allowed"
        >
          {submitting ? "Drilling…" : "Answer"}
        </button>

        <button
          type="button"
          onClick={answerUnsure}
          disabled={submitting}
          className="label text-ink-faint hover:text-rust underline-offset-4 transition-colors hover:underline disabled:no-underline"
        >
          I don&apos;t know
        </button>

        {asked > 0 && <Undo sessionId={sessionId} undoAction={undoAction} />}
      </div>
    </form>
  );
}

/**
 * Its own form, because it sits inside the answer form and nested forms are invalid HTML —
 * `form=""` on the button attaches it to the sibling instead.
 */
function Undo({
  sessionId,
  undoAction,
}: {
  sessionId: string;
  undoAction: (formData: FormData) => void;
}) {
  return (
    <>
      <form id="undo-last" action={undoAction} className="hidden">
        <input type="hidden" name="sessionId" value={sessionId} />
      </form>
      <button
        type="submit"
        form="undo-last"
        className="label text-ink-faint hover:text-rust underline-offset-4 transition-colors hover:underline"
      >
        ← Take back the last answer
      </button>
    </>
  );
}

/** Recorded on submit: a fast correct answer on hard material is a guess, and is discounted. */
function LatencyField({ shownAt }: { shownAt: React.RefObject<number> }) {
  const [value, setValue] = useState("0");
  return (
    <input
      type="hidden"
      name="latencyMs"
      value={value}
      onFocus={() => setValue(String(Date.now() - shownAt.current))}
      ref={(node) => {
        if (!node) return;
        const form = node.form;
        if (!form) return;
        const handler = () => setValue(String(Date.now() - shownAt.current));
        form.addEventListener("submit", handler);
        return () => form.removeEventListener("submit", handler);
      }}
    />
  );
}
