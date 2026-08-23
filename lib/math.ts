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

/* ── Typesetting text that arrived without any ──────────────────────────
   Questions read off a photograph or typed by a student come as plain text: "(x^2 + 3x)/(x
   + 3)". Nothing downstream can typeset that, so the Prove screen showed the source while
   its own options rendered properly. Converting at the point of ingestion means every
   later screen sees one shape.

   This began as a one-off migration script. It is a library function because the same
   conversion is needed at runtime, and a rule that lives in a script is a rule that only
   ever applies to what already existed.                                                */

/**
 * Replace individual mathematical atoms, not spans.
 *
 * A first version matched "regions that look mathematical" and swallowed whole English
 * sentences into the delimiters — "$What is the reciprocal of 2\frac{1}{3}$?". Each rule
 * below matches one self-contained expression and leaves the prose either side untouched,
 * which cannot make that mistake. Adjacent atoms typeset separately, which reads fine.
 */
const OPEN_M = "\u0001";
const CLOSE_M = "\u0002";

const RULES: [RegExp, string][] = [
  // mixed numbers first: 2(1)/(3) is two and a third, not two times a third
  [/(\d+)\s*\(\s*([^()$]{1,20}?)\s*\)\s*\/\s*\(\s*([^()$]{1,20}?)\s*\)/g, OPEN_M + "$1\\frac{$2}{$3}" + CLOSE_M],
  [/\(\s*([^()$]{1,20}?)\s*\)\s*\/\s*\(\s*([^()$]{1,20}?)\s*\)/g, OPEN_M + "\\frac{$1}{$2}" + CLOSE_M],
  // a bare numeric fraction, but not a date, a ratio in words, or something already typeset
  [/(?<![\w$/\\])(\d{1,3})\s*\/\s*(\d{1,3})(?![\w$/])/g, OPEN_M + "\\frac{$1}{$2}" + CLOSE_M],
  // powers, carrying any coefficient with them: 3x^2, 5^8, x^-4
  [/(?<![\w$\\^])((?:\d+)?[a-zA-Z]\w*|\d+)\^(-?\{?[\w+\-]{1,6}\}?)(?![\w^])/g, OPEN_M + "$1^{$2}" + CLOSE_M],
  [/√\(([^)]{1,20})\)/g, OPEN_M + "\\sqrt{$1}" + CLOSE_M],
  [/√(\w{1,6})/g, OPEN_M + "\\sqrt{$1}" + CLOSE_M],
];

/**
 * Unicode superscripts, which arrive from anything typed on a phone or transcribed loosely.
 * KaTeX passes them through without complaint, so they never look broken — they just never
 * become real superscripts either, which is the quieter failure.
 */
const SUPERSCRIPTS: Record<string, string> = {
  "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4",
  "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9",
  "ⁿ": "n", "ˣ": "x", "⁺": "+", "⁻": "-",
};
const SUPER_CLASS = `[${Object.keys(SUPERSCRIPTS).join("")}]`;

const desuper = (run: string): string =>
  [...run].map((c) => SUPERSCRIPTS[c] ?? c).join("");

/** Operators only make sense to convert once they sit inside a typeset expression. */
const INSIDE: [RegExp, string][] = [
  // handled separately below, but listed here so the ordering is obvious
  [/÷/g, "\\div "],
  [/×/g, "\\times "],
  [/·/g, "\\cdot "],
  [/−/g, "-"],
  [/\s+/g, " "],
];

/**
 * Markers, not dollars, until the very end.
 *
 * Writing `$…$` as each rule fires lets a later rule match inside an expression an earlier
 * one already built — the power rule ran inside a freshly-made \frac and produced
 * `$\frac{$5^{8}$}{…}$`. Marking finished regions and skipping them keeps each atom
 * converted exactly once. Inside a marker nothing more is needed anyway: `5^8` is already
 * valid LaTeX.
 */
const OPEN = OPEN_M;
const CLOSE = CLOSE_M;

function applyOutsideMarkers(text: string, pattern: RegExp, replacement: string): string {
  return text
    .split(new RegExp(`(${OPEN}[^${CLOSE}]*${CLOSE})`))
    .map((part) => (part.startsWith(OPEN) ? part : part.replace(pattern, replacement)))
    .join("");
}

function convert(text: string): string {
  if (/\$[^$\n]+\$/.test(text)) return text; // already typeset

  // x² and eˣ become x^{2} and e^{x} before anything else looks at them, so the later rules
  // see ordinary notation rather than characters they have no opinion about.
  let out = text.replace(
    new RegExp(`([A-Za-z0-9)\\]])(${SUPER_CLASS}+)`, "g"),
    (_m, base: string, run: string) => `${base}^{${desuper(run)}}`,
  );
  for (const [pattern, replacement] of RULES) {
    out = applyOutsideMarkers(out, pattern, replacement);
  }
  if (!out.includes(OPEN)) return text;

  // Pull an operator sitting between two finished expressions inside with them.
  out = out.replace(
    new RegExp(`${CLOSE}\\s*([÷×·−+\\-])\\s*${OPEN}`, "g"),
    (_m, op: string) => ` ${op} `,
  );

  return out.replace(new RegExp(`${OPEN}([^${CLOSE}]*)${CLOSE}`, "g"), (_m, inner: string) => {
    let e = inner;
    for (const [p, r] of INSIDE) e = e.replace(p, r);
    // The superscript pass emits x^{2} and the power rule wraps whatever follows ^ again,
    // so a converted unicode superscript came out as x^{{2}}. Collapse the extra pair
    // rather than teaching every rule about the others.
    e = e.replace(/\^\{\{([^{}]*)\}\}/g, "^{$1}");
    return `$${e.trim()}$`;
  });
}

/** Typeset plain mathematical text, leaving prose and anything already typeset alone. */
export const typesetPlain = (text: string): string => convert(text);

/**
 * Put back the backslash JSON ate.
 *
 * A model writing LaTeX inside a JSON string emits `"$\frac{3}{4}$"`. `\f` is a legal JSON
 * escape — form feed — so `JSON.parse` hands back a form feed followed by `rac{3}{4}`
 * without complaint, and KaTeX prints a red error where a fraction should be. Nothing
 * throws, nothing is logged, and the value looks correct in a debugger until you check the
 * code points. `\times`, `\neq`, `\begin` and `\right` go the same way, through tab,
 * newline, backspace and carriage return. `\sqrt` and `\alpha` are the lucky ones: those
 * are *invalid* JSON escapes, so the parse fails loudly and the request is retried.
 *
 * Form feed and backspace never occur in this content for any other reason, so they are
 * restored everywhere. Tab, newline and carriage return are ordinary inside the code
 * snippets probes carry, so those are restored only between `$...$`, where a raw control
 * character cannot have been intended.
 */
const ALWAYS: [number, string][] = [
  [0x0c, "\\f"],
  [0x08, "\\b"],
];
const IN_MATH: [number, string][] = [
  [0x09, "\\t"],
  [0x0a, "\\n"],
  [0x0d, "\\r"],
];

const swap = (text: string, table: [number, string][]): string =>
  table.reduce((acc, [code, latex]) => acc.split(String.fromCharCode(code)).join(latex), text);

function repairString(text: string): string {
  return swap(text, ALWAYS).replace(/\$[^$]*\$/g, (span) => swap(span, IN_MATH));
}

export function repairJsonLatex<T>(value: T): T {
  if (typeof value === "string") return repairString(value) as T;
  if (Array.isArray(value)) return value.map(repairJsonLatex) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, repairJsonLatex(v)]),
    ) as T;
  }
  return value;
}
