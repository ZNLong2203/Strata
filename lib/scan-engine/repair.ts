/**
 * Repair path planning.
 *
 * Not the shortest path from root to target — the shortest path skips exactly the
 * nodes that are shaky. We maximise accumulated weakness along a root → target path
 * by dynamic programming in topological order, then compress to a walkable length.
 */

import { ancestors, prereqsOf, successorIndex, topoSort } from "./graph";
import type { Belief, SkillGraph } from "./types";

export const MAX_REPAIR_STEPS = 5;

const weakness = (belief: Belief, v: string): number => 1 - (belief.can[v] ?? 1);

/**
 * Nodes that lie on some path from `rootId` to the target: reachable forward from the
 * root and backward from the target. Everything else is irrelevant to this repair.
 */
function corridor(g: SkillGraph, rootId: string): Set<string> {
  const beneathTarget = ancestors(g, g.targetId);
  beneathTarget.add(g.targetId);

  const successors = successorIndex(g);
  const forward = new Set<string>([rootId]);
  const stack = [rootId];
  while (stack.length > 0) {
    const v = stack.pop()!;
    for (const w of successors[v] ?? []) {
      if (!beneathTarget.has(w) || forward.has(w)) continue;
      forward.add(w);
      stack.push(w);
    }
  }
  return forward;
}

/**
 * `f(v) = W(v) + max f(u)` over successors inside the corridor, evaluated in reverse
 * topological order. O(V + E).
 */
export function planRepair(g: SkillGraph, belief: Belief, rootId: string): string[] {
  if (!(rootId in g.nodes)) return [];
  if (rootId === g.targetId) return [g.targetId];

  const inCorridor = corridor(g, rootId);
  if (!inCorridor.has(g.targetId)) return [rootId, g.targetId];

  const order = topoSort(g) ?? Object.keys(g.nodes);
  const successors = successorIndex(g);

  const best: Record<string, number> = {};
  const next: Record<string, string | null> = {};

  for (const v of [...order].reverse()) {
    if (!inCorridor.has(v)) continue;

    if (v === g.targetId) {
      best[v] = weakness(belief, v);
      next[v] = null;
      continue;
    }

    let bestScore = -Infinity;
    let bestNext: string | null = null;
    for (const w of successors[v] ?? []) {
      if (!inCorridor.has(w) || best[w] === undefined) continue;
      if (best[w]! > bestScore) {
        bestScore = best[w]!;
        bestNext = w;
      }
    }

    if (bestNext === null) continue; // dead end — cannot reach the target from here
    best[v] = weakness(belief, v) + bestScore;
    next[v] = bestNext;
  }

  const path: string[] = [];
  let cursor: string | null = rootId;
  while (cursor !== null && !path.includes(cursor)) {
    path.push(cursor);
    cursor = next[cursor] ?? null;
  }

  return compress(path, belief);
}

/**
 * Keep the root, keep the target, and fill the remaining slots with the weakest links
 * in between. A learner will walk five steps; they will abandon eleven.
 */
function compress(path: string[], belief: Belief): string[] {
  if (path.length <= MAX_REPAIR_STEPS) return path;

  const first = path[0]!;
  const last = path[path.length - 1]!;
  const middle = path.slice(1, -1);

  const kept = middle
    .map((v, i) => ({ v, i, w: weakness(belief, v) }))
    .sort((a, b) => b.w - a.w)
    .slice(0, MAX_REPAIR_STEPS - 2)
    .sort((a, b) => a.i - b.i)
    .map((entry) => entry.v);

  return [first, ...kept, last];
}

/**
 * The damage chain shown on the fracture screen: the repair path annotated with grade
 * and severity, rendered bottom-up as a vertical list. Never as a tree.
 */
export type DamageLink = {
  nodeId: string;
  label: string;
  grade: number;
  severity: "broken" | "shaky" | "held";
  isRoot: boolean;
  isTarget: boolean;
};

export function damageChain(g: SkillGraph, belief: Belief, path: readonly string[]): DamageLink[] {
  return path.map((id) => {
    const can = belief.can[id] ?? 1;
    return {
      nodeId: id,
      label: g.nodes[id]?.label ?? id,
      grade: g.nodes[id]?.typicalGrade ?? 0,
      severity: can < 0.35 ? "broken" : can < 0.7 ? "shaky" : "held",
      isRoot: id === path[0],
      isTarget: id === g.targetId,
    };
  });
}

/** How far back the fracture sits, in school years. The headline number. */
export function yearsBuried(g: SkillGraph, rootId: string): number {
  const root = g.nodes[rootId];
  const target = g.nodes[g.targetId];
  if (!root || !target) return 0;
  return Math.max(0, target.typicalGrade - root.typicalGrade);
}

export { prereqsOf };
