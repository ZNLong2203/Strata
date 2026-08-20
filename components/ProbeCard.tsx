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
}: {
  probe: PresentableProbe;
  sessionId: string;
  asked: number;
  estimate: number;
  action: (formData: FormData) => void;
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

  return (
    <form
      ref={formRef}
      action={action}
      onSubmit={() => setSubmitting(true)}
      className="flex w-full max-w-xl flex-col gap-8"
    >
      <input type="hidden" name="sessionId" value={sessionId} />
      <input type="hidden" name="probeId" value={probe.id} />
      <input type="hidden" name="nodeId" value={probe.nodeId} />
      <input type="hidden" name="answer" value={probe.format === "mcq" ? (selected ?? "") : text} />
      <LatencyField shownAt={shownAt} />

      <p className="eyebrow text-ink-faint">
        question {asked + 1} of ~{estimate}
      </p>

      <h1 className="font-display text-balance text-2xl leading-snug font-semibold sm:text-[1.75rem]">
        {probe.prompt}
      </h1>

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
                className={`group flex items-center gap-3 rounded-sm border px-4 py-3.5 text-left transition-all duration-150 ${
                  active
                    ? "border-drill bg-drill/10 text-ink"
                    : "border-hairline bg-panel text-ink-muted hover:border-uncertain hover:text-ink"
                }`}
              >
                <span
                  className={`font-mono text-[10px] transition-colors ${
                    active ? "text-drill" : "text-ink-faint"
                  }`}
                >
                  {index + 1}
                </span>
                <span className="text-[15px] leading-snug">{choice.text}</span>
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
            className="border-hairline bg-panel text-ink placeholder:text-ink-faint focus:border-drill w-full rounded-sm border px-4 py-3.5 font-mono text-[15px] outline-none transition-colors"
          />
          <p className="text-ink-faint text-xs">
            Typed, not chosen — there is nothing to guess between.
          </p>
        </div>
      )}

      <button
        type="submit"
        disabled={disabled}
        className="bg-ink text-void hover:bg-drill w-fit rounded-sm px-6 py-3 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-25"
      >
        {submitting ? "Drilling…" : "Answer"}
      </button>
    </form>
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
