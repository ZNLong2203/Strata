/**
 * Re-rate fragility across the whole graph in one pass.
 *
 * Rating each concept in isolation does not work: asked "is this notoriously the real gap
 * underneath later failures", a model says yes to almost everything, and the first pass
 * put 30 of 42 nodes at the maximum. A prior where three quarters of the candidates share
 * the top score carries no more information than a flat one.
 *
 * Ranking them against each other, with an explicit budget for how many may sit at each
 * level, forces the discrimination the prior actually needs.
 *
 *   npx tsx scripts/rate-fragility.ts
 */

import { readFileSync, writeFileSync } from "node:fs";
import * as z from "zod/v4";
import { SEED_FILES, getGraph } from "../lib/graphs";
import { structured } from "../lib/content/client";

const Schema = z.object({
  ratings: z.array(
    z.object({
      id: z.string(),
      fragility: z.number().int().min(1).max(5),
      why: z.string().describe("Six words or fewer"),
    }),
  ),
});

const subject = process.argv[2];
const target = subject ? SEED_FILES[subject] : undefined;
if (!subject || !target) {
  console.error(`usage: npx tsx scripts/rate-fragility.ts <${Object.keys(SEED_FILES).join(" | ")}>`);
  process.exit(1);
}
const graph = getGraph(subject);

const catalogue = Object.values(graph.nodes)
  .sort((a, b) => a.typicalGrade - b.typicalGrade)
  .map((n) => `${n.id} (grade ${n.typicalGrade}): ${n.statement}`)
  .join("\n");

const result = await structured({
  system: `You rank school concepts by how often each turns out to be the real, persistent
gap underneath a student's later failures — not by how hard it is to learn once, and not
by how important it is.

The most fragile concepts share a signature: they are quietly mis-learned early, the wrong
version keeps working for several years, and it only breaks much later somewhere that
looks unrelated. A concept that is hard but fails loudly and immediately is NOT fragile in
this sense — the student and the teacher both find out straight away.

Reply only with the requested JSON.`,
  user: `Rate every concept below from 1 to 5.

You must use the full range, and you must respect this budget, scaled to ${Object.keys(graph.nodes).length} concepts:
  5 — at most 15% of them. The notorious silent killers.
  4 — at most 22% of them.
  3 — the bulk.
  2 — at least 20%. Usually fail loudly, or rarely load-bearing later.
  1 — at least 10%.

Rating everything highly is the same as rating nothing. Discriminate.

CONCEPTS
${catalogue}`,
  schema: Schema,
  effort: "high",
});

const byId = new Map(result.ratings.map((r) => [r.id, r]));
const missing = Object.keys(graph.nodes).filter((id) => !byId.has(id));
if (missing.length > 0) console.warn("unrated (left unchanged):", missing.join(", "));

let source = readFileSync(target.path, "utf8");
let patched = 0;

for (const [id, rating] of byId) {
  const pattern = new RegExp(`(\\["${id}", "[^"]+", \\d+, )\\d+,`);
  if (!pattern.test(source)) continue;
  source = source.replace(pattern, `$1${rating.fragility},`);
  patched++;
}

writeFileSync(target.path, source);

const spread: Record<number, string[]> = {};
for (const r of result.ratings) (spread[r.fragility] ??= []).push(`${r.id} (${r.why})`);
for (const level of [5, 4, 3, 2, 1]) {
  const nodes = spread[level] ?? [];
  console.log(`\nfragility ${level} — ${nodes.length} nodes`);
  if (level >= 4 || level <= 2) for (const n of nodes) console.log(`   ${n}`);
}
console.log(`\npatched ${patched} rows`);
