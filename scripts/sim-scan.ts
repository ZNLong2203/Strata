/**
 * Runs the diagnostic engine against a simulated learner, on the terminal, with no
 * database, no API key and no UI. If this prints a correct root fracture, the hard
 * part of the product works.
 *
 *   npm run sim:scan                       -- default: root planted at frac-is-division
 *   npm run sim:scan -- frac-is-division 400
 */

import { mathCalculusGraph } from "../data/seed/math-calculus";
import { applyObservation, nextStep, startScan } from "../lib/scan-engine";
import { ancestors, candidateSet, successorIndex } from "../lib/scan-engine/graph";
import type { SkillGraph } from "../lib/scan-engine/types";

const SLIP = 0.1;
const GUESS = 0.25;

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

function answer(canDo: boolean, rng: () => number): boolean {
  return canDo ? rng() > SLIP : rng() < GUESS;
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
    const correct = answer(!broken.has(step.nodeId), rng);
    trace.push(
      `  probe ${i + 1}  grade ${String(g.nodes[step.nodeId]!.typicalGrade).padStart(2)}  ` +
        `${correct ? "✓" : "✗"}  ${g.nodes[step.nodeId]!.label}`,
    );
    state = applyObservation(state, { nodeId: step.nodeId, correct });
  }
  return { step: nextStep(state), probes: state.asked.length, trace };
}

const planted = process.argv[2] ?? "frac-is-division";
const trials = Number(process.argv[3] ?? 400);
const g = mathCalculusGraph;

console.log(`\ngraph: ${Object.keys(g.nodes).length} nodes · ${candidateSet(g).length} candidates beneath ${g.targetId}`);
console.log(`planted root: ${planted} (grade ${g.nodes[planted]?.typicalGrade})\n`);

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

let exact = 0;
let within1 = 0;
let probeTotal = 0;
for (let s = 0; s < trials; s++) {
  const r = runOne(g, planted, s + 1);
  probeTotal += r.probes;
  if (r.step.kind !== "fracture") continue;
  if (r.step.rootId === planted) exact++;
  else {
    const dist = Math.abs((g.nodes[r.step.rootId]?.typicalGrade ?? 0) - (g.nodes[planted]?.typicalGrade ?? 0));
    if (dist <= 1) within1++;
  }
}

console.log(`over ${trials} randomised runs`);
console.log(`  exact hit        ${((exact / trials) * 100).toFixed(1)}%`);
console.log(`  within one grade ${(((exact + within1) / trials) * 100).toFixed(1)}%`);
console.log(`  mean probes      ${(probeTotal / trials).toFixed(1)}\n`);

void ancestors;
