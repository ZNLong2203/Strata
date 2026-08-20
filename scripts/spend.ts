/**
 * Where the model calls went.
 *
 * Exists because the aggregate is misleading. Almost all of it is content authored once
 * and stored — probes, misconceptions, graphs — and a scan on a seeded subject makes no
 * model calls at all. Without the breakdown the natural response to a large total is to
 * stop using the thing rather than find out where it went.
 *
 *   npm run spend
 */
import { desc } from "drizzle-orm";
import { db, schema } from "../lib/db";

const KIND_NOTES: Record<string, string> = {
  probe: "authored once per concept, then stored forever",
  lesson: "authored once per concept + wrong idea, shared by everyone",
  embed: "one per concept, then stored",
  classify: "2 per typed question",
  "graph-extend": "once per skill nobody has asked about before",
  "graph-build": "once per subject",
  structured: "uncategorised",
};

const rows = await db.select().from(schema.modelCalls).orderBy(desc(schema.modelCalls.day));
if (rows.length === 0) {
  console.log("\nNo calls counted yet — accounting started after the content was authored.\n");
  process.exit(0);
}

const byKind: Record<string, number> = {};
for (const r of rows) byKind[r.kind] = (byKind[r.kind] ?? 0) + r.calls;
const total = Object.values(byKind).reduce((a, b) => a + b, 0);

console.log(`\n${total} model calls counted\n`);
for (const [kind, calls] of Object.entries(byKind).sort((a, b) => b[1] - a[1])) {
  console.log(`  ${kind.padEnd(14)} ${String(calls).padStart(5)}   ${KIND_NOTES[kind] ?? ""}`);
}

console.log(`\nby day`);
const byDay: Record<string, number> = {};
for (const r of rows) byDay[r.day] = (byDay[r.day] ?? 0) + r.calls;
for (const [day, calls] of Object.entries(byDay).sort().reverse().slice(0, 7)) {
  console.log(`  ${day}  ${String(calls).padStart(5)}`);
}

console.log(`
what a real session costs
  seeded question            0   graph and probes are stored
  typed question            +2   classify, then one embedding
  photo of marked work      +1   one vision read
  repair, all steps unseen  +5   and cached for everyone after
  repair, steps seen before  0
  skill nobody has asked    +1   once, ever, for that skill
`);
process.exit(0);
