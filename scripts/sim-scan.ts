/**
 * Runs the diagnostic engine against a simulated learner, on the terminal, with no
 * database, no API key and no UI. If this prints a correct root fracture, the hard
 * part of the product works.
 *
 *   npm run sim:scan                       -- default: root planted at frac-is-division
 *   npm run sim:scan -- frac-is-division 400
 */

import { getGraph, SEED_FILES } from "../lib/graphs";
import { applyObservation, nextStep, startScan } from "../lib/scan-engine";
import { ancestors, candidateSet, successorIndex } from "../lib/scan-engine/graph";
import type { SkillGraph } from "../lib/scan-engine/types";

import { GUESS_RATE, type ProbeFormat } from "../lib/scan-engine/types";

const SLIP = 0.1;

/**
 * Ground truth for a simulated learner: they hold everything except one planted gap.
 * Under noisy-AND that gap propagates — everything resting on it is unperformable too,
 * which is precisely the monotone structure the bisect exploits.
 */
function trueAbility(g: SkillGraph, plantedRoot: string): Set<string> {
  const broken = new Set<string>([plantedRoot]);
  const successors = successorIndex(g);
  const stack = [plantedRoot];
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

function answer(canDo: boolean, format: ProbeFormat, rng: () => number): boolean {
  return canDo ? rng() > SLIP : rng() < GUESS_RATE[format];
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function runOne(g: SkillGraph, plantedRoot: string, seed: number) {
  const broken = trueAbility(g, plantedRoot);
  const rng = mulberry32(seed);
  let state = startScan(g, g.nodes[g.targetId]!.typicalGrade);
  const trace: string[] = [];

  for (let i = 0; i < 8; i++) {
    const step = nextStep(state);
    if (step.kind !== "probe") {
      return { step, probes: state.asked.length, trace };
    }
    const correct = answer(!broken.has(step.nodeId), step.format, rng);
    trace.push(
      `  probe ${i + 1}  grade ${String(g.nodes[step.nodeId]!.typicalGrade).padStart(2)}  ` +
        `${step.format.padEnd(5)} ${correct ? "✓" : "✗"}  ${g.nodes[step.nodeId]!.label}`,
    );
    state = applyObservation(state, { nodeId: step.nodeId, correct, format: step.format });
  }
  return { step: nextStep(state), probes: state.asked.length, trace };
}

/** Only run the report when invoked as a script — this module also exports `runOne`
 *  to the test suite, and importing it must not print anything. */
const isEntry = process.argv[1]?.endsWith("sim-scan.ts") ?? false;

if (isEntry) {
  const subject = process.argv[2] ?? "math";
  if (!(subject in SEED_FILES)) {
    console.error(`unknown subject: ${subject} (have ${Object.keys(SEED_FILES).join(", ")})`);
    process.exit(1);
  }
  const g = getGraph(subject);
  const planted = process.argv[3] ?? (subject === "cs" ? "name-binding" : "frac-is-division");
  const trials = Number(process.argv[4] ?? 400);

  console.log(`\ngraph: ${Object.keys(g.nodes).length} nodes · ${candidateSet(g).length} candidates beneath ${g.targetId}`);
  console.log(`planted root: ${planted} (grade ${g.nodes[planted]?.typicalGrade})\n`);

  // A node that is not a prerequisite of the target is not in the search space at all, so
  // the scan can never name it and the run reports a flat 0%. That is a mis-specified
  // experiment rather than an engine failure, and it should say so instead of looking like
  // a result — the first CS sweep spent two nodes' worth of confusion on exactly this.
  if (!candidateSet(g).includes(planted)) {
    console.log(`  ⚠ ${planted} is not a prerequisite of ${g.targetId}, so it is outside the`);
    console.log(`    candidate set and cannot be diagnosed. Nothing below is meaningful.\n`);
  }

  const demo = runOne(g, planted, 7);
  console.log(demo.trace.join("\n"));
  if (demo.step.kind === "fracture") {
    const n = g.nodes[demo.step.rootId]!;
    console.log(
      `\n  → Root fracture: ${demo.step.rootId} (p=${demo.step.confidence.toFixed(2)}) ` +
        `after ${demo.probes} probes · grade ${n.typicalGrade} · ${demo.step.years} years buried`,
    );
    console.log(`  → Repair path: ${demo.step.path.map((id) => g.nodes[id]!.label).join("  →  ")}\n`);
  }

  /** Undirected hop distance in the DAG — a fairer miss metric than grade distance,
   *  because the upper graph is sparse and two adjacent nodes there can be years apart. */
  function hopDistance(g: SkillGraph, a: string, b: string): number {
    if (a === b) return 0;
    const succ = successorIndex(g);
    const seen = new Set([a]);
    let frontier = [a];
    for (let d = 1; d <= 4; d++) {
      const next: string[] = [];
      for (const v of frontier) {
        for (const w of [...(succ[v] ?? []), ...(g.prereqs[v] ?? [])]) {
          if (seen.has(w)) continue;
          if (w === b) return d;
          seen.add(w);
          next.push(w);
        }
      }
      frontier = next;
    }
    return 99;
  }

  let exact = 0;
  let within1 = 0;
  let adjacent = 0;
  let probeTotal = 0;
  for (let s = 0; s < trials; s++) {
    const r = runOne(g, planted, s + 1);
    probeTotal += r.probes;
    if (r.step.kind !== "fracture") continue;
    if (r.step.rootId === planted) exact++;
    else {
      const dist = Math.abs((g.nodes[r.step.rootId]?.typicalGrade ?? 0) - (g.nodes[planted]?.typicalGrade ?? 0));
      if (dist <= 1) within1++;
      if (hopDistance(g, planted, r.step.rootId) <= 1) adjacent++;
    }
  }

  console.log(`over ${trials} randomised runs`);
  console.log(`  exact hit        ${((exact / trials) * 100).toFixed(1)}%`);
  console.log(`  within one grade ${(((exact + within1) / trials) * 100).toFixed(1)}%`);
  console.log(`  exact or adjacent ${(((exact + adjacent) / trials) * 100).toFixed(1)}%`);
  console.log(`  mean probes      ${(probeTotal / trials).toFixed(1)}\n`);

  void ancestors;
}
