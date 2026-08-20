import katex from "katex";

/**
 * Render `$…$` segments as real mathematics, on the server.
 *
 * A maths tool that shows "(2)/(5) ÷ (3)/(4)" is asking to be taken less seriously than one
 * that shows a stacked fraction, and the difference is most of what a reader judges in the
 * first second. This is server-side on purpose: KaTeX is around 270kB, and none of it needs
 * to reach the browser when every expression we display is known before the response is
 * sent. Only the stylesheet ships.
 *
 * Everything outside the delimiters is escaped, and KaTeX runs with `trust: false`, so the
 * commands that can emit markup or links are refused. That matters because these strings
 * are written by a model, not by us.
 */
export function renderMath(text: string): string {
  if (!text.includes("$")) return escapeHtml(text);

  let out = "";
  let cursor = 0;

  // Non-greedy across a single line: an unmatched `$` should stay a dollar sign rather than
  // swallowing the rest of the sentence.
  const pattern = /\$([^$\n]+?)\$/g;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    out += escapeHtml(text.slice(cursor, match.index));
    out += renderOne(match[1]!);
    cursor = match.index + match[0].length;
  }

  return out + escapeHtml(text.slice(cursor));
}

function renderOne(expression: string): string {
  try {
    return katex.renderToString(expression, {
      throwOnError: false,
      output: "html",
      trust: false,
      strict: false,
      displayMode: false,
    });
  } catch {
    // A malformed expression is still information — show the source rather than nothing.
    return escapeHtml(`$${expression}$`);
  }
}

const ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

const escapeHtml = (s: string): string => s.replace(/[&<>"']/g, (c) => ENTITIES[c]!);

/** True when a string carries maths worth rendering, for callers deciding whether to bother. */
export const hasMath = (text: string): boolean => /\$[^$\n]+\$/.test(text);
