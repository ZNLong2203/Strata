import { csRecursionGraph } from "@/data/seed/cs-recursion";
import { mathCalculusGraph } from "@/data/seed/math-calculus";
import type { SkillGraph } from "@/lib/scan-engine/types";

/**
 * Hand-reviewed graphs, compiled into the bundle rather than read from the database.
 *
 * This is deliberate. The demo path must not depend on a network round-trip or on a model
 * being reachable, and a graph that ships with the code cannot drift from the probes and
 * tests written against it.
 */
const REGISTRY: Record<string, SkillGraph> = {
  math: mathCalculusGraph,
  cs: csRecursionGraph,
};

/** Where each graph is authored, so the enrichment scripts can rewrite it in place. */
export const SEED_FILES: Record<string, { path: string; exportName: string }> = {
  math: { path: "data/seed/math-calculus.ts", exportName: "mathCalculusGraph" },
  cs: { path: "data/seed/cs-recursion.ts", exportName: "csRecursionGraph" },
};

/**
 * The graph for a subject, optionally re-pointed at a different target skill.
 *
 * The candidate set is derived from `targetId`, so swapping it is all that is needed to
 * scan a different failed question against the same prerequisite structure — no second
 * graph, no duplicated nodes.
 */
export function getGraph(subject: string, targetId?: string): SkillGraph {
  const graph = REGISTRY[subject];
  if (!graph) throw new Error(`no seeded graph for subject: ${subject}`);
  if (!targetId || targetId === graph.targetId) return graph;
  if (!(targetId in graph.nodes)) throw new Error(`unknown target: ${targetId}`);
  return { ...graph, targetId };
}

export const SUBJECTS = Object.keys(REGISTRY);

/** Every grade present in the graph, shallowest first — the rows of the depth gauge. */
export function gradeLadder(graph: SkillGraph): number[] {
  const grades = new Set(Object.values(graph.nodes).map((n) => n.typicalGrade));
  return [...grades].sort((a, b) => b - a);
}
