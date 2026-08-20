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
import type { Belief, BktParams, SkillGraph } from "./types";
import {
  CONFIDENCE_TO_STOP,
  MIN_PROBES_BEFORE_SOLID,
  NO_FRACTURE,
  NO_FRACTURE_PRIOR,
  SOLID_POSTERIOR,
  ENDGAME_HYPOTHESES,
  ENDGAME_PROBES,
  ENDGAME_THRESHOLD,
  MAX_PROBES,
  SOLID_THRESHOLD,
} from "./types";

/**
 * How well the ground under `v` holds — the geometric mean of confidence in its
 * prerequisites.
 *
 * Deliberately not the product, which is what this was first: a product hands every leaf
 * a free 1.0 and penalises a node for having four prerequisites rather than one, and
 * that arity bias drags the diagnosis to the bottom of the graph every time. Nor the
 * bare minimum used by `supportOf` — that answers "can they perform it", where one weak
 * link is decisive, whereas the question here is "has the ground given way", where a
 * single shaky prerequisite among four is weaker evidence than four shaky ones.
 */
export function foundationOf(g: SkillGraph, belief: Belief, v: string): number {
  const prereqs = prereqsOf(g, v);
  if (prereqs.length === 0) return 1;

  let logSum = 0;
  for (const u of prereqs) logSum += Math.log(Math.max(1e-6, belief.can[u] ?? 1));
  return Math.exp(logSum / prereqs.length);
}

/**
 * Foundation strength measured against what it *should* have been.
 *
 * The raw value cannot be compared across depths. Noisy-AND compounds, so a grade-11
 * skill sitting on an eight-level chain has a thin foundation even for an excellent
 * learner — that is the model behaving correctly, not a signal. Comparing raw
 * foundations across nodes therefore rules out the entire upper graph before a single
 * question is asked, and the diagnosis can only ever land low.
 *
 * The question worth asking is not "is the ground under v strong" but "has the ground
 * under v given way relative to expectation", so the value is normalised by the same
 * quantity computed from the opening beliefs.
 */
export function relativeFoundation(
  g: SkillGraph,
  belief: Belief,
  baseline: Belief,
  v: string,
): number {
  const base = foundationOf(g, baseline, v);
  if (base <= 1e-9) return 1;
  return Math.min(1, foundationOf(g, belief, v) / base);
}

/**
 * The **prior** over where the root fracture lies, before any probe:
 *
 *   the learner does NOT hold v   ×   everything beneath v IS held
 *
 * which is the definition of a root fracture stated directly as a probability. This is
 * a starting point only — once probing begins the posterior is carried forward by
 * `updateRootPosterior`, never recomputed from the belief state.
 *
 * Recomputing it each step was the first version, and it was wrong in an instructive
 * way: doubt spread downward from a failure destroyed the very foundation term the true
 * root needs intact to score at all, so the diagnosis slid to the bottom of the graph
 * every time. Where the root *is* and how shaky each node *feels* are two different
 * questions, and they need two different distributions.
 */
export function rootPrior(g: SkillGraph, belief: Belief): Record<string, number> {
  const candidates = candidateSet(g);
  const raw: Record<string, number> = {};
  let total = 0;

  for (const v of candidates) {
    const score = (1 - (belief.own[v] ?? 0.5)) * foundationOf(g, belief, v) * fragility(g, v);
    raw[v] = score;
    total += score;
  }

  // The learner failed the target, so a slip is one explanation among the node
  // hypotheses. It starts small and grows on every question they get right.
  raw[NO_FRACTURE] = total * NO_FRACTURE_PRIOR;
  total += raw[NO_FRACTURE]!;

  if (total <= 0) {
    const uniform = 1 / Math.max(1, candidates.length);
    return Object.fromEntries(candidates.map((v) => [v, uniform]));
  }
  for (const v of Object.keys(raw)) raw[v] = raw[v]! / total;
  return raw;
}

/**
 * How failure-prone a concept is. Real domain knowledge, and it belongs in the prior:
 * gaps are not uniformly distributed across a curriculum, and a flat prior throws away
 * the best evidence available before a single question is asked.
 *
 * Reads the authored 1–5 rating, centred on 3 so an unrated node is neutral. It used to
 * be inferred from the number of documented misconceptions, which turned out to measure
 * authoring effort rather than learners — 41 of 42 nodes carried exactly one, so the
 * prior favoured the single row that had been written out properly.
 */
export function fragility(g: SkillGraph, v: string): number {
  const rating = g.nodes[v]?.fragility ?? 3;
  return 1 + 0.25 * (rating - 3);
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

/**
 * Bayes update over root location — noisy binary search.
 *
 * If the root sits at or beneath `probed`, then under weakest link the learner cannot
 * perform `probed`, so a correct answer could only have been a guess. If the root lies
 * elsewhere, they can perform it, and a wrong answer could only have been a slip. That
 * gives an exact likelihood for each hypothesis:
 *
 *              root at/below probed        root elsewhere
 *   correct           P(G)                    1 − P(S)
 *   wrong          1 − P(G)                     P(S)
 *
 * Noise-free elimination is the P(G) = P(S) = 0 corner of this; the guess and slip
 * rates are what keep one unlucky answer from discarding the right hypothesis outright.
 */
export function updateRootPosterior(
  prior: Record<string, number>,
  anc: Record<string, Set<string>>,
  probed: string,
  correct: boolean,
  params: BktParams,
): Record<string, number> {
  const below = anc[probed] ?? new Set<string>();
  // NO_FRACTURE means the learner holds everything, so it is never "at or below".
  const atOrBelow = (r: string) => r !== NO_FRACTURE && (r === probed || below.has(r));

  const out: Record<string, number> = {};
  let total = 0;

  for (const [r, mass] of Object.entries(prior)) {
    const likelihood = atOrBelow(r)
      ? correct
        ? params.guess
        : 1 - params.guess
      : correct
        ? 1 - params.slip
        : params.slip;

    const posterior = mass * likelihood;
    out[r] = posterior;
    total += posterior;
  }

  if (total <= 0) return { ...prior };
  for (const r of Object.keys(out)) out[r] = out[r]! / total;
  return out;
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
/**
 * Endgame probe: stop learning about the field and test the definition directly.
 *
 * Information gain is the right objective while the field is wide — it asks whatever
 * tells you most about the whole distribution. But a root fracture is not defined by
 * where the mass sits; it is defined as *a node the learner does not hold whose
 * prerequisites they do*. Once a leader emerges, the fastest route to a defensible
 * answer is to go and check that second clause.
 *
 * So the endgame probes the leader's shakiest unprobed prerequisite. A correct answer
 * confirms the foundation and with it the leader; a wrong one says the real fracture is
 * deeper and hands the search a new direction. Either outcome is worth more than another
 * question about the field at large.
 *
 * If every prerequisite is already confirmed, it falls back to separating the top two:
 * where the leaders sit in a prerequisite relationship, the deeper one is the separator.
 */
function endgameProbe(
  g: SkillGraph,
  decision: Record<string, number>,
  belief: Belief,
  anc: Record<string, Set<string>>,
  askedSet: Set<string>,
): string | null {
  const ranked = Object.entries(decision)
    .filter(([id]) => id !== g.targetId && id !== NO_FRACTURE)
    .sort((a, b) => b[1] - a[1]);
  if (ranked.length === 0) return null;

  // Restrict attention to the hypotheses still in contention and renormalise. Asking
  // what best informs all forty candidates is the wrong question once the answer is
  // down to three of them.
  const live = ranked.slice(0, ENDGAME_HYPOTHESES);
  const mass = live.reduce((sum, [, p]) => sum + p, 0);
  if (mass <= 0) return null;

  const restricted: Record<string, number> = {};
  for (const [id, p] of live) restricted[id] = p / mass;

  let bestNode: string | null = null;
  let bestGain = -Infinity;

  for (const v of Object.keys(g.nodes)) {
    if (v === g.targetId || askedSet.has(v)) continue;
    const { gain } = informationGain(restricted, anc[v] ?? new Set(), v);
    if (gain > bestGain) {
      bestGain = gain;
      bestNode = v;
    }
  }

  // Nothing separates them — fall back to confirming the leader's foundation directly,
  // which is the second clause of the root-fracture definition.
  if (bestNode === null || bestGain <= 1e-6) {
    const [leaderId] = live[0]!;
    const unconfirmed = prereqsOf(g, leaderId).filter((u) => u in g.nodes && !askedSet.has(u));
    if (unconfirmed.length === 0) return null;
    return unconfirmed.reduce((weakest, u) =>
      (belief.can[u] ?? 1) < (belief.can[weakest] ?? 1) ? u : weakest,
    );
  }

  return bestNode;
}

export function selectProbe(
  g: SkillGraph,
  posterior: Record<string, number>,
  asked: readonly string[],
  probeQuality: (nodeId: string) => number = () => 1,
  belief?: Belief,
  baseline?: Belief,
): ProbeCandidate | null {
  const p = posterior;
  const anc = ancestorIndex(g);
  const askedSet = new Set(asked);

  const budgetLeft = MAX_PROBES - asked.length;
  // Separate the leaders the *decision* will be made between, which is the combined
  // score — not the raw search posterior.
  const decision = belief && baseline ? rootScore(g, belief, posterior, baseline) : posterior;
  const leader = Math.max(0, ...Object.values(decision));

  if (belief !== undefined && budgetLeft <= ENDGAME_PROBES && leader > ENDGAME_THRESHOLD) {
    const nodeId = endgameProbe(g, decision, belief, anc, askedSet);
    if (nodeId !== null && probeQuality(nodeId) > 0) {
      const { gain, mass } = informationGain(p, anc[nodeId] ?? new Set(), nodeId);
      return { nodeId, gain, mass, score: gain };
    }
  }

  let best: ProbeCandidate | null = null;

  for (const v of Object.keys(p)) {
    // The target is where the learner already failed — probing it tells us nothing, and
    // NO_FRACTURE is a hypothesis, not a place to ask a question.
    if (v === g.targetId || v === NO_FRACTURE || askedSet.has(v)) continue;

    const quality = probeQuality(v);
    if (quality <= 0) continue;

    const { gain, mass } = informationGain(p, anc[v] ?? new Set(), v);
    const score = gain * quality;
    if (best === null || score > best.score) best = { nodeId: v, gain, mass, score };
  }

  return best;
}

/**
 * The final answer combines two independent sources of evidence.
 *
 * The search posterior says *where the bisect has cornered the fracture*. But it has a
 * blind spot: two nodes that fall on the same side of every probe keep their prior ratio
 * forever, because every likelihood update multiplies them identically. A node can be
 * cornered without ever being distinguished from its neighbour.
 *
 * The belief state has the complementary strength — it carries direct measurement at
 * each node — and the complementary weakness of not knowing where the search has been.
 * Multiplying them applies both:
 *
 *   score(v) = p(root = v) · (1 − P(L_v)) · foundation(v)
 *              ─────────────   ──────────   ─────────────
 *              search says      measured     ground below
 *               it's here       as shaky     still holds
 */
export function rootScore(
  g: SkillGraph,
  belief: Belief,
  posterior: Record<string, number>,
  baseline: Belief,
): Record<string, number> {
  const out: Record<string, number> = {};
  let total = 0;

  for (const [v, mass] of Object.entries(posterior)) {
    if (v === g.targetId) continue;
    // The no-fracture hypothesis carries no belief-state evidence of its own; it is
    // already fully expressed by the likelihood updates that got it here.
    const score =
      v === NO_FRACTURE
        ? mass
        : mass * (1 - (belief.own[v] ?? 0.5)) * relativeFoundation(g, belief, baseline, v);
    out[v] = score;
    total += score;
  }

  if (total <= 0) return { ...posterior };
  for (const v of Object.keys(out)) out[v] = out[v]! / total;
  return out;
}

export type StopDecision =
  | { stop: false }
  | { stop: true; reason: "confident" | "budget" | "single-candidate"; rootId: string; confidence: number }
  | { stop: true; reason: "solid" };

export function shouldStop(
  g: SkillGraph,
  belief: Belief,
  posterior: Record<string, number>,
  asked: readonly string[],
  baseline: Belief,
): StopDecision {
  const candidates = candidateSet(g).filter((v) => v !== g.targetId);

  // Reads P(L), not P(C): weakest-link caps performance at the shakiest prerequisite, so
  // P(C) in the upper graph reflects the foundation rather than the skill itself.
  const everythingHolds = candidates.every((v) => (belief.own[v] ?? 0) > SOLID_THRESHOLD);
  if (everythingHolds) return { stop: true, reason: "solid" };

  const p = rootScore(g, belief, posterior, baseline);
  const none = p[NO_FRACTURE] ?? 0;

  const entries = Object.entries(p)
    .filter(([id]) => id !== NO_FRACTURE)
    .sort((a, b) => b[1] - a[1]);
  const leader = entries[0];
  if (leader === undefined) return { stop: true, reason: "solid" };

  const [rootId, confidence] = leader;

  // "Your foundation is sound" is a claim, and it needs evidence behind it. Early on the
  // no-fracture hypothesis outweighs every individual node simply because the node mass
  // is spread across forty of them — leading with it there would end every scan before
  // the first question. It only wins once correct answers have actually earned it.
  const enoughAsked = asked.length >= MIN_PROBES_BEFORE_SOLID;
  if (enoughAsked && (none > SOLID_POSTERIOR || (asked.length >= MAX_PROBES && none > confidence))) {
    return { stop: true, reason: "solid" };
  }

  if (confidence > CONFIDENCE_TO_STOP && confidence > none) {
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
 * A posterior whose entropy *rises* across consecutive probes is the signature of a
 * guess or a slip: an answer that contradicted the evidence so far and flattened the
 * distribution instead of sharpening it.
 *
 * Note what this is not. Realised entropy is allowed to rise on any single surprising
 * observation — that is ordinary Bayesian updating, not a bug. What is guaranteed is
 * that *expected* posterior entropy falls, which is exactly the information gain the
 * probe was selected to maximise. Two consecutive rises are unlikely enough to be worth
 * answering with a cleaner channel.
 */
export function isOscillating(entropyTrace: readonly number[]): boolean {
  if (entropyTrace.length < 3) return false;
  const [a, b, c] = entropyTrace.slice(-3) as [number, number, number];
  return c > b && b > a;
}
