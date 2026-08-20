/**
 * One-off authoring pass: bring every seed node up to three documented misconceptions
 * and give it an explicit fragility rating.
 *
 * Why this exists. Probe quality is bounded by misconception coverage — a node with one
 * documented misconception can only support a two-option probe, which is a coin flip and
 * tells the belief update almost nothing. And the prior was reading misconception *count*
 * as a proxy for how failure-prone a concept is, which quietly meant "how much effort did
 * the author put into this row". Both are data problems, not code problems.
 *
 * Output is rewritten in place as reviewable TypeScript. Read the diff — these are the
 * words a learner sees on the fracture screen.
 *
 *   npx tsx scripts/enrich-seed.ts
 */

import { readFileSync, writeFileSync } from "node:fs";
import * as z from "zod/v4";
import { SEED_FILES, getGraph } from "../lib/graphs";
import { structured } from "../lib/content/client";
import type { Misconception, SkillGraph } from "../lib/scan-engine/types";

const SYSTEM = `You catalogue the specific wrong ideas real students hold about school
subjects — mathematics, computer science, and the sciences.

A misconception is not "they find it hard" or "they forget the rule". It is a coherent
belief that produces predictable wrong answers — a rule that works for a while and then
silently stops working. State it the way a student would say it out loud.

Fragility is how often this concept turns out to be the real, persistent gap underneath
later failures — not how hard it is to learn once. Concepts that are quietly mis-learned
and then relied on for years are the most fragile. 1 means rarely the root cause,
5 means notoriously so.

Reply only with the requested JSON.`;

const EnrichedSchema = z.object({
  misconceptions: z
    .array(
      z.object({
        id: z.string().describe("kebab-case, short, specific to the wrong idea"),
        text: z.string().describe("How a student holding it would put it, one sentence"),
      }),
    )
    .min(3)
    .max(3),
  fragility: z.number().int().min(1).max(5),
});

async function enrich(graph: SkillGraph, nodeId: string) {
  const node = graph.nodes[nodeId]!;
  const existing = node.misconceptions.map((m) => `  - ${m.id}: ${m.text}`).join("\n");

  const result = await structured({
    system: SYSTEM,
    user: `CONCEPT
  label: ${node.label}
  claim: ${node.statement}
  normally taught around grade ${node.typicalGrade}

ALREADY DOCUMENTED — keep these verbatim, ids and all, and add new distinct ones until
there are exactly three:
${existing}

Each misconception must produce a DIFFERENT wrong answer from the others. Two phrasings
of the same underlying error are useless to us: a student picking one wrong option rather
than another is the signal we act on.

Also rate this concept's fragility from 1 to 5.`,
    schema: EnrichedSchema,
    effort: "high",
  });

  return { nodeId, ...result };
}

const escape = (s: string) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');

function emit(
  graph: SkillGraph,
  enriched: Map<string, { misconceptions: Misconception[]; fragility: number }>,
  header: string,
  exportName: string,
): string {
  const order = Object.keys(graph.nodes).sort(
    (a, b) => graph.nodes[a]!.typicalGrade - graph.nodes[b]!.typicalGrade,
  );

  let grade = -1;
  const rows: string[] = [];

  for (const id of order) {
    const node = graph.nodes[id]!;
    if (node.typicalGrade !== grade) {
      grade = node.typicalGrade;
      rows.push(`\n  // ── Grade ${grade} ${"─".repeat(Math.max(0, 56 - String(grade).length))}`);
    }

    const data = enriched.get(id);
    const misconceptions = data?.misconceptions ?? node.misconceptions;
    const fragility = data?.fragility ?? 3;
    const prereqs = (graph.prereqs[id] ?? []).map((p) => `"${p}"`).join(", ");
    const misc = misconceptions
      .map((m) => `    ["${m.id}", "${escape(m.text)}"],`)
      .join("\n");

    rows.push(
      `  ["${id}", "${escape(node.label)}", ${node.typicalGrade}, ${fragility},\n` +
        `   "${escape(node.statement)}",\n` +
        `   [${prereqs}],\n` +
        `   [\n${misc}\n   ]],`,
    );
  }

  return `${header}
const rows: Row[] = [
${rows.join("\n")}
];

export const ${exportName} = defineGraph("${graph.subject}", "${graph.targetId}", rows);
`;
}

const subject = process.argv[2];
const target = subject ? SEED_FILES[subject] : undefined;
if (!subject || !target) {
  console.error(`usage: npx tsx scripts/enrich-seed.ts <${Object.keys(SEED_FILES).join(" | ")}>`);
  process.exit(1);
}

const graph = getGraph(subject);
const ids = Object.keys(graph.nodes);

// Keep the file's existing doc comment — it explains choices a regeneration cannot infer.
const existingSource = readFileSync(target.path, "utf8");
const header = existingSource.slice(0, existingSource.indexOf("const rows: Row[] = ["));
const enriched = new Map<string, { misconceptions: Misconception[]; fragility: number }>();

console.log(`enriching ${ids.length} nodes…`);

const BATCH = 6;
for (let i = 0; i < ids.length; i += BATCH) {
  const batch = ids.slice(i, i + BATCH);
  const results = await Promise.allSettled(batch.map((id) => enrich(graph, id)));
  for (const [j, r] of results.entries()) {
    const id = batch[j]!;
    if (r.status === "fulfilled") {
      enriched.set(id, { misconceptions: r.value.misconceptions, fragility: r.value.fragility });
      process.stdout.write(".");
    } else {
      process.stdout.write("!");
      console.error(`\n  ${id}: ${String(r.reason).slice(0, 120)}`);
    }
  }
}

console.log(`\nenriched ${enriched.size}/${ids.length}`);
writeFileSync(target.path, emit(graph, enriched, header, target.exportName));
console.log(`wrote ${target.path}`);
