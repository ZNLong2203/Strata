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
import { renderMath, typesetPlain } from "../lib/math";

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
  const prompt = typesetPlain(probe.prompt);
  const choices = probe.choices?.map((c) => ({ ...c, text: typesetPlain(c.text) })) ?? null;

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
