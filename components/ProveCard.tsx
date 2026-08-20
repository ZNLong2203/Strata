"use client";

import { useState } from "react";

export function ProveCard({
  sessionId,
  questionHtml,
  isCode,
  options,
  action,
}: {
  sessionId: string;
  questionHtml: string;
  isCode: boolean;
  options: { id: string; text: string; html: string }[];
  action: (formData: FormData) => void;
}) {
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <form action={action} className="mt-7 flex flex-col gap-6">
      <input type="hidden" name="sessionId" value={sessionId} />
      <input type="hidden" name="answer" value={selected ?? ""} />

      <p
        className={`border-rust bg-paper-raised border-l-4 py-4 pl-5 leading-relaxed ${
          isCode ? "font-mono text-[15px] whitespace-pre-wrap" : "text-[19px]"
        }`}
        dangerouslySetInnerHTML={{ __html: questionHtml }}
      />

      <div className="grid gap-2.5 sm:grid-cols-2">
        {options.map((option, index) => {
          const active = selected === option.id;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => setSelected(option.id)}
              aria-pressed={active}
              className={`flex items-center gap-3 border-2 px-4 py-3.5 text-left font-mono text-[15px] transition-colors ${
                active
                  ? "border-moss bg-moss/15 text-ink"
                  : "border-hairline bg-paper-raised text-ink-mid hover:border-rule hover:text-ink"
              }`}
            >
              <span className="border-hairline text-ink-faint flex h-5 w-5 shrink-0 items-center justify-center border font-sans text-[10px] font-bold">
                {index + 1}
              </span>
              <span dangerouslySetInnerHTML={{ __html: option.html }} />
            </button>
          );
        })}
      </div>

      <button
        type="submit"
        disabled={selected === null}
        className="display border-rule bg-rule text-paper hover:bg-moss w-fit border-2 px-7 py-3 text-sm font-bold tracking-wide uppercase transition-colors disabled:border-hairline disabled:bg-transparent disabled:text-ink-faint disabled:cursor-not-allowed"
      >
        Answer
      </button>
    </form>
  );
}
