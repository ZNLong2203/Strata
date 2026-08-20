/**
 * Probe selection — "git bisect, for your understanding".
 *
 * Under downward closure (if you can do v you can do everything v rests on) the
 * ancestor set is monotone, and every monotone structure is binary-searchable.
 * Answering correctly at v eliminates everything beneath it; answering incorrectly
 * collapses the candidate set to v and below.
 *
 * Each probe is chosen to maximise information gain, which peaks when the probe
 * halves the posterior mass over where the root fracture lies.
 */

import { ancestorIndex, candidateSet, prereqsOf } from "./graph";
import type { Belief, SkillGraph } from "./types";
import { CONFIDENCE_TO_STOP, MAX_PROBES, SOLID_THRESHOLD } from "./types";

/**
 * p(root fracture = v), unnormalised:
 *
 *   the learner does NOT hold v   ×   everything beneath v IS held
 *
 * which is the definition of a root fracture stated directly as a probability.
 */
export function rootPosterior(g: SkillGraph, belief: Belief): Record<string, number> {
  const candidates = candidateSet(g);
  const raw: Record<string, number> = {};
  let total = 0;

  for (const v of candidates) {
    let foundation = 1;
    for (const u of prereqsOf(g, v)) foundation *= belief.can[u] ?? 1;
    const score = (1 - (belief.own[v] ?? 0.5)) * foundation;
    raw[v] = score;
    total += score;
  }

  if (total <= 0) {
    const uniform = 1 / Math.max(1, candidates.length);
    return Object.fromEntries(candidates.map((v) => [v, uniform]));
  }
  for (const v of candidates) raw[v] = raw[v]! / total;
  return raw;
}

export function entropy(p: Record<string, number>): number {
  let h = 0;
  for (const value of Object.values(p)) {
    if (value > 0) h -= value * Math.log2(value);
  }
  return h;
}

function restrictedEntropy(p: Record<string, number>, keep: (id: string) => boolean): number {
  let mass = 0;
  for (const [id, value] of Object.entries(p)) if (keep(id)) mass += value;
  if (mass <= 0) return 0;

  let h = 0;
  for (const [id, value] of Object.entries(p)) {
    if (!keep(id) || value <= 0) continue;
    const q = value / mass;
    h -= q * Math.log2(q);
  }
  return h;
}

/**
 *   m(v)  = Σ p(root = u)  for u ∈ Anc(v) ∪ {v}
 *   IG(v) = H(p) − [ m·H(p | wrong) + (1 − m)·H(p | correct) ]
 *
 * Maximised at m ≈ 0.5 — the node that halves the belief mass.
 */
export function informationGain(
  p: Record<string, number>,
  below: Set<string>,
  v: string,
): { gain: number; mass: number } {
  const inBelow = (id: string) => id === v || below.has(id);

  let mass = 0;
  for (const [id, value] of Object.entries(p)) if (inBelow(id)) mass += value;

  const h0 = entropy(p);
  const hWrong = restrictedEntropy(p, inBelow);
  const hCorrect = restrictedEntropy(p, (id) => !inBelow(id));

  return { gain: h0 - (mass * hWrong + (1 - mass) * hCorrect), mass };
}

export type ProbeCandidate = {
  nodeId: string;
  gain: number;
  mass: number;
  score: number;
};

/**
 * `probeQuality` in [0,1] penalises nodes that are hard to isolate — no reviewed
 * probe available, or a concept too abstract to test in twenty seconds. Selection
 * balances "how much does this tell me" against "can I even ask it cleanly".
 */
export function selectProbe(
  g: SkillGraph,
  belief: Belief,
  asked: readonly string[],
  probeQuality: (nodeId: string) => number = () => 1,
): ProbeCandidate | null {
  const p = rootPosterior(g, belief);
  const anc = ancestorIndex(g);
  const askedSet = new Set(asked);

  let best: ProbeCandidate | null = null;

  for (const v of Object.keys(p)) {
    // The target is where the learner already failed — probing it tells us nothing.
    if (v === g.targetId || askedSet.has(v)) continue;

    const quality = probeQuality(v);
    if (quality <= 0) continue;

    const { gain, mass } = informationGain(p, anc[v] ?? new Set(), v);
    const score = gain * quality;
    if (best === null || score > best.score) best = { nodeId: v, gain, mass, score };
  }

  return best;
}

export type StopDecision =
  | { stop: false }
  | { stop: true; reason: "confident" | "budget" | "single-candidate"; rootId: string; confidence: number }
  | { stop: true; reason: "solid" };

export function shouldStop(
  g: SkillGraph,
  belief: Belief,
  asked: readonly string[],
): StopDecision {
  const candidates = Object.keys(belief.own).filter((v) => v in g.nodes);

  // No fracture: the foundation holds. A real and reportable outcome, not a failure.
  const everythingHolds = candidates.every((v) => (belief.can[v] ?? 0) > SOLID_THRESHOLD);
  if (everythingHolds) return { stop: true, reason: "solid" };

  const p = rootPosterior(g, belief);
  const entries = Object.entries(p).sort((a, b) => b[1] - a[1]);
  const leader = entries[0];
  if (leader === undefined) return { stop: true, reason: "solid" };

  const [rootId, confidence] = leader;

  if (confidence > CONFIDENCE_TO_STOP) {
    return { stop: true, reason: "confident", rootId, confidence };
  }
  if (entries.length === 1) {
    return { stop: true, reason: "single-candidate", rootId, confidence };
  }
  if (asked.length >= MAX_PROBES) {
    return { stop: true, reason: "budget", rootId, confidence };
  }
  return { stop: false };
}

/**
 * A posterior that flips between deep and shallow across probes is the signature of
 * a guess or a slip. The engine answers with one confirming probe at the current
 * leader in short-answer form, which drops the guess rate from 0.25 to 0.05.
 */
export function isOscillating(entropyTrace: readonly number[]): boolean {
  if (entropyTrace.length < 3) return false;
  const [a, b, c] = entropyTrace.slice(-3) as [number, number, number];
  return b > a || c > b;
}
