/**
 * The belief network.
 *
 *   P(C_v) = P(L_v) · ∏ P(C_u)     for every prerequisite u of v
 *
 * That product is the thesis of this project written as an equation: one low value
 * deep in the graph multiplies through and degrades everything above it, even when
 * every skill above it is individually fine. That is what learning debt is.
 */

import { prereqsOf, topoSort } from "./graph";
import type { Belief, BktParams, SkillGraph } from "./types";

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

/** ∏ P(C_u) over the prerequisites of v — how well the ground under v holds. */
export function supportOf(g: SkillGraph, belief: Belief, v: string): number {
  let support = 1;
  for (const u of prereqsOf(g, v)) {
    support *= belief.can[u] ?? 1;
  }
  return support;
}

/** Recompute every P(C) from P(L) in topological order. Cheap: |V| ≈ 60. */
export function recomputeCan(g: SkillGraph, belief: Belief): void {
  const order = topoSort(g) ?? Object.keys(g.nodes);
  for (const v of order) {
    belief.can[v] = clamp((belief.own[v] ?? 0.5) * supportOf(g, belief, v));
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
 *              signal is too diffuse and we would rather probe than guess.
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
  const prior = clamp((belief.own[nodeId] ?? 0.5) * support);
  const posterior = correct ? bktCorrect(prior, params) : bktWrong(prior, params);

  // Back out the node's own skill from the observed performance. On a wrong answer
  // only (1 − λ) of the movement is attributed here; the rest goes to the foundation.
  const attributable = correct ? 1 : 1 - params.blame;
  const implied = support > 1e-6 ? posterior / support : posterior;
  belief.own[nodeId] = clamp(
    (belief.own[nodeId] ?? 0.5) + attributable * (implied - (belief.own[nodeId] ?? 0.5)),
  );

  propagate(g, belief, nodeId, correct, posterior, params.blame, 2);

  // Learning during diagnosis is pinned off; during repair it is not.
  if (params.learn > 0) {
    belief.own[nodeId] = clamp(
      belief.own[nodeId]! + (1 - belief.own[nodeId]!) * params.learn,
    );
  }

  recomputeCan(g, belief);
}

function propagate(
  g: SkillGraph,
  belief: Belief,
  from: string,
  correct: boolean,
  posterior: number,
  blame: number,
  depth: number,
): void {
  if (depth <= 0) return;
  const decay = blame / (3 - depth); // weaker the further the evidence travels

  for (const u of prereqsOf(g, from)) {
    const current = belief.own[u];
    if (current === undefined) continue;

    belief.own[u] = correct
      ? // success above implies the ground below held
        clamp(current + (1 - current) * decay * posterior)
      : // failure above casts doubt downward, proportional to how badly it went
        clamp(current * (1 - decay * (1 - posterior)));

    propagate(g, belief, u, correct, posterior, blame, depth - 1);
  }
}
