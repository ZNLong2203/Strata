/**
 * Repair LaTeX that JSON.parse quietly ate before it reached the database.
 *
 * A model writing `"$\\frac{3}{4}$"` inside JSON emits one backslash, and `\\f` is a legal
 * JSON escape, so the value arrives as a form feed followed by `rac{3}{4}`. KaTeX then
 * prints a red error where a fraction should be. `lib/content/client.ts` now repairs this
 * on the way in; this fixes rows written before it did.
 *
 * Idempotent, and safe to run whenever `npm run spend` shows fresh authoring.
 *
 *   npm run repair:latex
 *
 * Needs DATABASE_URL. No model calls.
 */
import { eq } from "drizzle-orm";
import { db, schema } from "../lib/db";
import { repairJsonLatex } from "../lib/math";

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
let touched = 0;

// ---- lessons -------------------------------------------------------------
for (const row of await db.select().from(schema.lessons)) {
  const reframe = repairJsonLatex(row.reframe);
  const simParams = repairJsonLatex(row.simParams);
  if (same(reframe, row.reframe) && same(simParams, row.simParams)) continue;
  await db
    .update(schema.lessons)
    .set({ reframe, simParams })
    .where(eq(schema.lessons.nodeId, row.nodeId));
  console.log(`  lesson      ${row.nodeId} / ${row.misconceptionId || "(none)"}`);
  touched++;
}

// ---- repair steps --------------------------------------------------------
for (const row of await db.select().from(schema.repairSteps)) {
  const reframe = repairJsonLatex(row.reframe);
  const simParams = repairJsonLatex(row.simParams);
  if (same(reframe, row.reframe) && same(simParams, row.simParams)) continue;
  await db
    .update(schema.repairSteps)
    .set({ reframe, simParams })
    .where(eq(schema.repairSteps.id, row.id));
  console.log(`  repair step ${row.nodeId} (session ${row.sessionId.slice(0, 8)})`);
  touched++;
}

// ---- probes --------------------------------------------------------------
for (const row of await db.select().from(schema.probes)) {
  const prompt = repairJsonLatex(row.prompt);
  const code = repairJsonLatex(row.code);
  const choices = repairJsonLatex(row.choices);
  const acceptable = repairJsonLatex(row.acceptable);
  if (
    same(prompt, row.prompt) && same(code, row.code) &&
    same(choices, row.choices) && same(acceptable, row.acceptable)
  ) continue;
  await db
    .update(schema.probes)
    .set({ prompt, code, choices, acceptable })
    .where(eq(schema.probes.id, row.id));
  console.log(`  probe       ${row.id}`);
  touched++;
}

console.log(touched === 0 ? "\nNothing to repair." : `\n${touched} row(s) repaired.`);
process.exit(0);
