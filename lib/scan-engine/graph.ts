/** Graph utilities and the invariants every prerequisite DAG must satisfy. */

import type { SkillGraph } from "./types";

export function prereqsOf(g: SkillGraph, v: string): string[] {
  return g.prereqs[v] ?? [];
}

/** Reverse adjacency: `successors[u]` = nodes that depend on u. */
export function successorIndex(g: SkillGraph): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const v of Object.keys(g.nodes)) out[v] ??= [];
  for (const v of Object.keys(g.nodes)) {
    for (const u of prereqsOf(g, v)) (out[u] ??= []).push(v);
  }
  return out;
}

/**
 * Kahn's algorithm, prerequisites first.
 * Returns null when the graph contains a cycle — a prerequisite relation cannot,
 * so a cycle means the graph is wrong and must be regenerated rather than patched.
 */
export function topoSort(g: SkillGraph): string[] | null {
  const ids = Object.keys(g.nodes);
  const indegree: Record<string, number> = {};
  for (const v of ids) indegree[v] = prereqsOf(g, v).filter((u) => u in g.nodes).length;

  const successors = successorIndex(g);
  const queue = ids.filter((v) => indegree[v] === 0);
  const order: string[] = [];

  while (queue.length > 0) {
    const v = queue.shift()!;
    order.push(v);
    for (const w of successors[v] ?? []) {
      indegree[w] = (indegree[w] ?? 0) - 1;
      if (indegree[w] === 0) queue.push(w);
    }
  }

  return order.length === ids.length ? order : null;
}

/** All transitive prerequisites of `v`, excluding `v` itself. */
export function ancestors(g: SkillGraph, v: string): Set<string> {
  const seen = new Set<string>();
  const stack = [...prereqsOf(g, v)];
  while (stack.length > 0) {
    const u = stack.pop()!;
    if (seen.has(u) || !(u in g.nodes)) continue;
    seen.add(u);
    stack.push(...prereqsOf(g, u));
  }
  return seen;
}

/** Memoised ancestor sets — the probe selector asks for these on every candidate. */
export function ancestorIndex(g: SkillGraph): Record<string, Set<string>> {
  const order = topoSort(g);
  const index: Record<string, Set<string>> = {};
  const ids = order ?? Object.keys(g.nodes);
  for (const v of ids) {
    const set = new Set<string>();
    for (const u of prereqsOf(g, v)) {
      if (!(u in g.nodes)) continue;
      set.add(u);
      for (const a of index[u] ?? ancestors(g, u)) set.add(a);
    }
    index[v] = set;
  }
  return index;
}

/** The candidate set for a scan: the target plus everything beneath it. */
export function candidateSet(g: SkillGraph): string[] {
  return [g.targetId, ...ancestors(g, g.targetId)].filter((v) => v in g.nodes);
}

export type GraphIssue =
  | { kind: "cycle" }
  | { kind: "missing-node"; from: string; to: string }
  | { kind: "grade-inversion"; prereq: string; node: string; prereqGrade: number; nodeGrade: number }
  | { kind: "missing-target"; targetId: string };

/**
 * The three guards from docs/algorithms.md, minus embedding dedupe (which needs
 * vectors and runs in the content layer). Every generated graph passes through here
 * before it is allowed near a learner.
 */
export function validateGraph(g: SkillGraph): GraphIssue[] {
  const issues: GraphIssue[] = [];

  if (!(g.targetId in g.nodes)) {
    issues.push({ kind: "missing-target", targetId: g.targetId });
  }

  for (const v of Object.keys(g.nodes)) {
    for (const u of prereqsOf(g, v)) {
      if (!(u in g.nodes)) {
        issues.push({ kind: "missing-node", from: u, to: v });
        continue;
      }
      // A prerequisite cannot be taught after the thing it supports.
      const pg = g.nodes[u]!.typicalGrade;
      const ng = g.nodes[v]!.typicalGrade;
      if (pg > ng) {
        issues.push({ kind: "grade-inversion", prereq: u, node: v, prereqGrade: pg, nodeGrade: ng });
      }
    }
  }

  if (topoSort(g) === null) issues.push({ kind: "cycle" });

  return issues;
}

/** Drops grade-inverted and dangling edges. Cycles are not repairable — regenerate. */
export function pruneInvalidEdges(g: SkillGraph): SkillGraph {
  const prereqs: Record<string, string[]> = {};
  for (const v of Object.keys(g.nodes)) {
    prereqs[v] = prereqsOf(g, v).filter((u) => {
      const node = g.nodes[u];
      return node !== undefined && node.typicalGrade <= g.nodes[v]!.typicalGrade;
    });
  }
  return { ...g, prereqs };
}
