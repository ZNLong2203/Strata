/**
 * The belief network.
 *
 *   P(C_v) = min( P(L_v), min P(C_u) )     over every prerequisite u of v
 *
 * Weakest link. You can perform v only as well as the shakiest thing it stands on —
 * so one broken idea deep in the graph caps everything above it, however solid each of
 * those skills is on its own. That cap is what learning debt is.
 *
 * The first version of this used a product, ∏ P(C_u), which reads well and is wrong in
 * practice: it decays geometrically with chain depth, so a grade-11 skill resting on an
 * eight-level chain floored at the clamp *before any evidence arrived*, for every
 * learner. Three things downstream silently stopped working — foundation comparison,
 * damage-chain severity, and the repair-path weighting — because all three were reading
 * a saturated constant. A product also says twenty adequate prerequisites are worse than
 * one broken one, which is not how prerequisite structure behaves.
 */

import { prereqsOf, topoSort } from "./graph";
import type { Belief, BktParams, SkillGraph } from "./types";
import { BLAME_DECAY, PROPAGATION_DECAY, PROPAGATION_DEPTH } from "./types";

const FLOOR = 0.02;
const CEIL = 0.98;

export const clamp = (x: number, lo = FLOOR, hi = CEIL): number =>
  Math.min(hi, Math.max(lo, x));

/**
 * Prior mastery by grade distance. Material taught long ago is likelier to be held —
 * which is exactly why a gap in old material is such a strong signal when found.
 */
export function priorFor(typicalGrade: number, learnerGrade: number): number {
  return clamp(0.55 + 0.05 * (learnerGrade - typicalGrade), 0.35, 0.92);
}

export function initBelief(g: SkillGraph, learnerGrade: number): Belief {
  const own: Record<string, number> = {};
  for (const [id, node] of Object.entries(g.nodes)) {
    own[id] = priorFor(node.typicalGrade, learnerGrade);
  }
  const belief: Belief = { own, can: {} };
  recomputeCan(g, belief);
  return belief;
}

/** The weakest prerequisite of v — how well the ground under v holds. */
export function supportOf(g: SkillGraph, belief: Belief, v: string): number {
  let support = 1;
  for (const u of prereqsOf(g, v)) {
    support = Math.min(support, belief.can[u] ?? 1);
  }
  return support;
}

/** Recompute every P(C) from P(L) in topological order. Cheap: |V| ≈ 60. */
export function recomputeCan(g: SkillGraph, belief: Belief): void {
  const order = topoSort(g) ?? Object.keys(g.nodes);
  for (const v of order) {
    belief.can[v] = clamp(Math.min(belief.own[v] ?? 0.5, supportOf(g, belief, v)));
  }
}

/* ── Bayesian Knowledge Tracing (Corbett & Anderson, 1995) ───────────────── */

export function bktCorrect(prior: number, p: BktParams): number {
  const num = prior * (1 - p.slip);
  return clamp(num / (num + (1 - prior) * p.guess));
}

export function bktWrong(prior: number, p: BktParams): number {
  const num = prior * p.slip;
  return clamp(num / (num + (1 - prior) * (1 - p.guess)));
}

/**
 * A correct answer in under two seconds on material well below the learner's grade
 * is a guess, not a demonstration. Raise the guess rate for that observation only,
 * rather than trusting it at face value.
 */
export function adjustedGuess(p: BktParams, latencyMs?: number): number {
  if (latencyMs === undefined || latencyMs > 2000) return p.guess;
  return Math.min(0.6, p.guess + 0.2);
}

/**
 * Fold one observation into the belief state.
 *
 * Down pass  — a wrong answer implicates v *or* anything beneath it, so a share λ of
 *              the blame is spread to prerequisites, two levels deep. Beyond that the
 * Up pass    — recompute every P(C) from the revised P(L) in topological order.
 *
 * A correct answer runs the mirror image: under downward closure, success at v is
 * evidence that everything beneath v holds.
 */
export function observe(
  g: SkillGraph,
  belief: Belief,
  nodeId: string,
  correct: boolean,
  p: BktParams,
  latencyMs?: number,
): void {
  const params: BktParams = { ...p, guess: adjustedGuess(p, correct ? latencyMs : undefined) };

  const support = supportOf(g, belief, nodeId);
  const prior = clamp(Math.min(belief.own[nodeId] ?? 0.5, support));
  const posterior = correct ? bktCorrect(prior, params) : bktWrong(prior, params);

  // Back out the node's own skill from the observed performance. On a wrong answer
  // only (1 − λ) of the movement is attributed here; the rest goes to the foundation.
  //
  // Evidence may only move belief in the direction it points: a wrong answer can lower
  // a node's skill estimate and never raise it, and a correct answer the reverse. Without
  // this guard a small support made `posterior / support` exceed 1, and a *wrong* answer
  // pinned the node's own skill at the ceiling — the exact opposite of what was observed.
  const before = belief.own[nodeId] ?? 0.5;
  const attributable = correct ? 1 : 1 - params.blame;
  // Under weakest-link, an observation constrains min(own, support). When the support is
  // the binding constraint the observation says little about this node's own skill, so
  // the implied value is only meaningful relative to how much slack the support leaves.
  const implied = support > 1e-6 ? Math.min(1, posterior / support) : posterior;
  const moved = before + attributable * (implied - before);
  belief.own[nodeId] = clamp(correct ? Math.max(before, moved) : Math.min(before, moved));

  propagate(g, belief, nodeId, correct, posterior, params);

  // Learning during diagnosis is pinned off; during repair it is not.
  if (params.learn > 0) {
    belief.own[nodeId] = clamp(
      belief.own[nodeId]! + (1 - belief.own[nodeId]!) * params.learn,
    );
  }

  recomputeCan(g, belief);
}

/**
 * Carry the evidence down the graph.
 *
 * Downward closure makes a correct answer close to a logical implication: you cannot
 * perform v without everything v rests on, so success lifts the whole region beneath it.
 * Failure is only a direction to search, so its blame is deliberately faint and dies out
 * within a couple of hops — the *location* of the fracture is decided by the root
 * posterior in `select.ts`, not here. This function shapes how shaky each node looks on
 * the damage chain and how the repair path is weighted; it does not steer the search.
 */
function propagate(
  g: SkillGraph,
  belief: Belief,
  from: string,
  correct: boolean,
  posterior: number,
  params: BktParams,
): void {
  const seen = new Set<string>([from]);
  let frontier = prereqsOf(g, from).filter((u) => u in belief.own);
  let hop = 1;

  while (frontier.length > 0 && hop <= PROPAGATION_DEPTH) {
    const strength = correct
      ? params.lift * Math.pow(PROPAGATION_DECAY, hop - 1)
      : params.blame * Math.pow(BLAME_DECAY, hop - 1);
    const next: string[] = [];

    for (const u of frontier) {
      if (seen.has(u)) continue;
      seen.add(u);

      const current = belief.own[u]!;
      belief.own[u] = correct
        ? // success above vouches for the ground below
          clamp(current + (1 - current) * strength * posterior)
        : // failure above casts doubt downward, in proportion to how badly it went
          clamp(current * (1 - strength * (1 - posterior)));

      for (const w of prereqsOf(g, u)) {
        if (!seen.has(w) && w in belief.own) next.push(w);
      }
    }

    frontier = next;
    hop++;
  }
}
