/**
 * Put the mathematics back into stored probes.
 *
 * These were authored as LaTeX, then flattened to "(2)/(5)" by an earlier pass that banned
 * it — correctly at the time, because nothing rendered it. Now KaTeX does, so the ban was
 * the wrong fix and this reverses it. `2(1)/(3)` was a mixed number all along.
 *
 * Mechanical rather than regenerated: the patterns are few and regular, the conversion is
 * checked by rendering every result, and re-authoring 87 probes would spend real money to
 * recover something that is still there in a different shape.
 *
 *   npx tsx scripts/retypeset.ts [--write]
 */

import { eq } from "drizzle-orm";
import { db, schema } from "../lib/db";
import { renderMath } from "../lib/math";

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

/** Operators only make sense to convert once they sit inside a typeset expression. */
const INSIDE: [RegExp, string][] = [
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

  let out = text;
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
    return `$${e.trim()}$`;
  });
}

const write = process.argv.includes("--write");
const rows = await db
  .select()
  .from(schema.probes)
  .innerJoin(schema.skillNodes, eq(schema.probes.nodeId, schema.skillNodes.id))
  .where(eq(schema.skillNodes.subjectId, "math"));

let changed = 0;
let broken = 0;
const samples: string[] = [];

for (const row of rows) {
  const probe = row.probes;
  const prompt = convert(probe.prompt);
  const choices = probe.choices?.map((c) => ({ ...c, text: convert(c.text) })) ?? null;

  const before = JSON.stringify([probe.prompt, probe.choices]);
  const after = JSON.stringify([prompt, choices]);
  if (before === after) continue;

  // Every converted string is rendered before it is trusted.
  for (const text of [prompt, ...(choices?.map((c) => c.text) ?? [])]) {
    const html = renderMath(text);
    if (html.includes("katex-error") || (text.includes("$") && !html.includes("katex"))) {
      broken++;
      console.log(`  ✗ ${text.slice(0, 70)}`);
    }
  }

  if (samples.length < 10 && prompt !== probe.prompt) {
    samples.push(`    ${probe.prompt.slice(0, 60)}\n      → ${prompt.slice(0, 68)}`);
  }

  changed++;
  if (write) {
    await db.update(schema.probes).set({ prompt, choices }).where(eq(schema.probes.id, probe.id));
  }
}

console.log(`\n  ${changed} of ${rows.length} math probes ${write ? "rewritten" : "would change"}`);
console.log(`  ${broken} produced markup KaTeX could not render`);
console.log(`\n  samples:\n${samples.join("\n")}`);
process.exit(broken > 0 ? 1 : 0);
