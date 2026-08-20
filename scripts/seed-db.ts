/**
 * Load the hand-reviewed graph into Postgres and author a probe for every node.
 *
 * This is what makes the demo path free of model calls: once probes are stored and
 * marked reviewed, a scan reads them from the database and never authors anything live.
 * A judge poking at the deployed app with no network to Google still gets the full loop.
 *
 *   npx tsx scripts/seed-db.ts
 */

import { eq } from "drizzle-orm";
import { SEED_FILES, getGraph } from "../lib/graphs";
import { db, schema } from "../lib/db";
import { authorProbe } from "../lib/content/probe-author";
import type { ProbeFormat, SkillGraph } from "../lib/scan-engine/types";
import { validateGraph } from "../lib/scan-engine/graph";

const LABELS: Record<string, string> = { math: "Mathematics", cs: "Computer science" };

const only = process.argv[2];
const graphs: { subject: string; label: string; graph: SkillGraph }[] = Object.keys(SEED_FILES)
  .filter((subject) => !only || subject === only)
  .map((subject) => ({
    subject,
    label: LABELS[subject] ?? subject,
    graph: getGraph(subject),
  }));

for (const { subject, label, graph } of graphs) {
  const issues = validateGraph(graph);
  if (issues.length > 0) {
    console.error(`${subject}: refusing to seed an invalid graph`, issues);
    process.exit(1);
  }

  await db
    .insert(schema.subjects)
    .values({ id: subject, label, seeded: false })
    .onConflictDoUpdate({ target: schema.subjects.id, set: { label } });

  const nodes = Object.values(graph.nodes);
  await db
    .insert(schema.skillNodes)
    .values(
      nodes.map((n) => ({
        id: n.id,
        subjectId: subject,
        label: n.label,
        statement: n.statement,
        typicalGrade: n.typicalGrade,
        fragility: n.fragility ?? 3,
        misconceptions: n.misconceptions,
      })),
    )
    .onConflictDoUpdate({
      target: schema.skillNodes.id,
      set: {
        label: schema.skillNodes.label,
        statement: schema.skillNodes.statement,
        typicalGrade: schema.skillNodes.typicalGrade,
        fragility: schema.skillNodes.fragility,
        misconceptions: schema.skillNodes.misconceptions,
      },
    });

  const edges = Object.entries(graph.prereqs).flatMap(([nodeId, prereqs]) =>
    prereqs.map((prereqId) => ({ prereqId, nodeId })),
  );
  if (edges.length > 0) {
    await db.insert(schema.skillEdges).values(edges).onConflictDoNothing();
  }

  console.log(`${subject}: ${nodes.length} nodes, ${edges.length} edges`);

  // ── Probes ────────────────────────────────────────────────────────────
  const existing = await db
    .select({ nodeId: schema.probes.nodeId, format: schema.probes.format })
    .from(schema.probes)
    .innerJoin(schema.skillNodes, eq(schema.probes.nodeId, schema.skillNodes.id))
    .where(eq(schema.skillNodes.subjectId, subject));
  const have = new Set(existing.map((p) => `${p.nodeId}:${p.format}`));

  const wanted: { nodeId: string; format: ProbeFormat }[] = [];
  for (const node of nodes) {
    for (const format of ["mcq", "short"] as const) {
      if (!have.has(`${node.id}:${format}`)) wanted.push({ nodeId: node.id, format });
    }
  }

  console.log(`authoring ${wanted.length} probes (${have.size} already stored)…`);

  const BATCH = 6;
  let written = 0;
  let failed: string[] = [];

  for (let i = 0; i < wanted.length; i += BATCH) {
    const batch = wanted.slice(i, i + BATCH);
    const results = await Promise.allSettled(
      batch.map((w) => authorProbe({ graph, nodeId: w.nodeId, format: w.format })),
    );

    const rows: (typeof schema.probes.$inferInsert)[] = [];
    for (const [j, result] of results.entries()) {
      const { nodeId, format } = batch[j]!;
      if (result.status !== "fulfilled") {
        failed.push(`${nodeId}:${format}`);
        process.stdout.write("!");
        continue;
      }

      const authored = result.value;
      rows.push(
        authored.format === "mcq"
          ? {
              id: `${nodeId}--mcq`,
              nodeId,
              format: "mcq",
              prompt: authored.probe.prompt,
              code: authored.probe.code,
              choices: authored.probe.choices,
              answerId: authored.probe.answerId,
              reviewed: true,
            }
          : {
              id: `${nodeId}--short`,
              nodeId,
              format: "short",
              prompt: authored.probe.prompt,
              code: authored.probe.code,
              acceptable: authored.probe.acceptable.map((a) => a.trim().toLowerCase()),
              reviewed: true,
            },
      );
      process.stdout.write(".");
    }

    if (rows.length > 0) {
      await db.insert(schema.probes).values(rows).onConflictDoNothing();
      written += rows.length;
    }
  }

  console.log(`\n${subject}: ${written} probes written, ${failed.length} failed`);
  if (failed.length > 0) console.log("  failed:", failed.join(", "));

  const ready = failed.length === 0;
  await db
    .update(schema.subjects)
    .set({ seeded: ready })
    .where(eq(schema.subjects.id, subject));
  console.log(`${subject}: seeded=${ready}`);
}

process.exit(0);
