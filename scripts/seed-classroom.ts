/**
 * A demo cohort, diagnosed by the real engine.
 *
 * The classroom view needs a class, and inventing its numbers would make it a mockup. So
 * this runs simulated students through the actual scan — the real belief network, the real
 * probe selection, the stored probes — and stores whatever it concludes, right or wrong.
 * The aggregate is therefore an honest picture of what the diagnostic does across a group,
 * including the roughly one in three it places on a neighbouring concept.
 *
 * Uses stored probes only, so it costs nothing to run.
 *
 *   npx tsx scripts/seed-classroom.ts [cohortName] [size]
 */

import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, schema } from "../lib/db";
import { getGraph } from "../lib/graphs";
import { getProbe } from "../lib/probes";
import { persistOutcome, recordObservation, replayScan } from "../lib/session";
import { successorIndex } from "../lib/scan-engine/graph";
import { SEED_QUESTIONS } from "../data/seed/questions";

const cohort = process.argv[2] ?? "demo-class";
const size = Number(process.argv[3] ?? 24);

/**
 * Gaps in a real class are not uniform — they cluster, because a cohort sat through the
 * same lessons. A third share one root, a quarter share another, the rest are scattered,
 * and a few have nothing wrong underneath at all.
 */
const POPULATION: { planted: string | null; share: number }[] = [
  { planted: "frac-is-division", share: 0.33 },
  { planted: "integer-ops", share: 0.21 },
  { planted: "distributive", share: 0.13 },
  { planted: "exponent-rules", share: 0.13 },
  { planted: "place-value", share: 0.08 },
  { planted: null, share: 0.12 }, // no fracture: the newest skill is the problem
];

const seed = SEED_QUESTIONS.find((q) => q.id === "int-by-parts")!;
const graph = getGraph(seed.subject, seed.targetNodeId);
const successors = successorIndex(graph);

function brokenSet(root: string): Set<string> {
  const broken = new Set([root]);
  const stack = [root];
  while (stack.length > 0) {
    const v = stack.pop()!;
    for (const w of successors[v] ?? []) {
      if (broken.has(w)) continue;
      broken.add(w);
      stack.push(w);
    }
  }
  return broken;
}

function rng(seedValue: number) {
  let a = seedValue >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const roster: (string | null)[] = [];
for (const { planted, share } of POPULATION) {
  for (let i = 0; i < Math.round(size * share); i++) roster.push(planted);
}
while (roster.length < size) roster.push(null);

await db.delete(schema.sessions).where(eq(schema.sessions.anonId, cohort));
console.log(`seeding ${roster.length} students into "${cohort}"…`);

let found = 0;
let solid = 0;
let exact = 0;

for (const [index, planted] of roster.entries()) {
  const random = rng(index * 7919 + 13);
  const broken = planted ? brokenSet(planted) : new Set<string>();

  const sessionId = randomUUID();
  await db.insert(schema.sessions).values({
    id: sessionId,
    anonId: cohort,
    subjectId: seed.subject,
    targetNodeId: seed.targetNodeId,
    seedQuestion: seed.question,
    learnerGrade: 12,
    status: "scanning",
  });

  for (let step = 0; step < 10; step++) {
    const scan = await replayScan(sessionId);
    if (!scan || scan.step.kind !== "probe") break;

    const probe = await getProbe(scan.step.nodeId, scan.step.format, seed.subject);
    const canDo = !broken.has(scan.step.nodeId);

    // Real guessing and slipping, so the aggregate carries real noise.
    const guess = probe.choices ? 1 / probe.choices.length : 0.05;
    const correct = canDo ? random() > 0.1 : random() < guess;

    const choice = probe.choices?.find((c) =>
      correct ? !c.misconceptionId : Boolean(c.misconceptionId),
    );

    await recordObservation({
      sessionId,
      nodeId: scan.step.nodeId,
      probeId: probe.id,
      correct,
      optionCount: probe.choices?.length,
      chosenMisconceptionId: choice?.misconceptionId,
      latencyMs: 4000 + Math.round(random() * 12000),
    });
  }

  await persistOutcome(sessionId);
  const final = await replayScan(sessionId);
  if (final?.step.kind === "fracture") {
    found++;
    if (final.step.rootId === planted) exact++;
  } else if (final?.step.kind === "solid") {
    solid++;
  }
  process.stdout.write(".");
}

console.log(
  `\n${roster.length} scanned · ${found} fractures · ${solid} sound foundations · ` +
    `${exact} placed exactly on the planted gap`,
);
process.exit(0);
