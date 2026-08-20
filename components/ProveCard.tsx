"use client";

import { useState } from "react";

export function ProveCard({
  sessionId,
  question,
  options,
  action,
}: {
  sessionId: string;
  question: string;
  options: { id: string; text: string }[];
  action: (formData: FormData) => void;
}) {
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <form action={action} className="mt-8 flex flex-col gap-6">
      <input type="hidden" name="sessionId" value={sessionId} />
      <input type="hidden" name="answer" value={selected ?? ""} />

      <p className="border-drill bg-panel border-l-2 py-4 pl-5 font-mono text-[15px] leading-relaxed whitespace-pre-wrap">
        {question}
      </p>

      <div className="grid gap-2.5 sm:grid-cols-2">
        {options.map((option, index) => {
          const active = selected === option.id;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => setSelected(option.id)}
              aria-pressed={active}
              className={`flex items-center gap-3 rounded-sm border px-4 py-3.5 text-left font-mono text-[15px] transition-all ${
                active
                  ? "border-healed bg-healed/10 text-ink"
                  : "border-hairline bg-panel text-ink-muted hover:border-uncertain hover:text-ink"
              }`}
            >
              <span className="text-ink-faint font-sans text-[10px]">{index + 1}</span>
              {option.text}
            </button>
          );
        })}
      </div>

      <button
        type="submit"
        disabled={selected === null}
        className="bg-ink text-void hover:bg-healed w-fit rounded-sm px-6 py-3 text-sm font-semibold transition-colors disabled:opacity-25"
      >
        Answer
      </button>
    </form>
  );
}
