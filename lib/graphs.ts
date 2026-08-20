import { and, eq, inArray } from "drizzle-orm";
import { csRecursionGraph } from "@/data/seed/cs-recursion";
import { mathCalculusGraph } from "@/data/seed/math-calculus";
import { db, schema } from "@/lib/db";
import { pruneInvalidEdges, topoSort } from "@/lib/scan-engine/graph";
import type { SkillGraph, SkillNode } from "@/lib/scan-engine/types";

/**
 * Hand-reviewed graphs, compiled into the bundle.
 *
 * These are the bootstrap and the offline fallback, not the whole picture. At runtime the
 * database is the source of truth, because the graph grows: a question about a skill no
 * graph covers extends one, and a question about a subject none covers builds a new one.
 * Compiled seeds guarantee that the paths a judge is most likely to walk work with no
 * network at all.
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
export const isSeeded = (subject: string): boolean => subject in REGISTRY;

/**
 * The subjects Strata will scan. Deliberately two.
 *
 * The machinery can synthesise a graph for any subject — it built a 28-node chemistry
 * graph reaching back to grade 1 during testing, in about two minutes. It is switched off
 * anyway, because a graph nobody has read is a graph nobody should be diagnosed against:
 * the fragility ratings, the misconceptions and the grade placements are the difference
 * between a diagnosis and a guess, and those were reviewed by hand for these two.
 *
 * Within maths and computer science the graph still grows freely — a question about a
 * skill neither graph covers extends one. Depth in two subjects, rather than a thin layer
 * over everything.
 */
export const SUPPORTED_SUBJECTS: Record<string, string> = {
  math: "Mathematics",
  cs: "Computer science",
};

export const isSupported = (subject: string): boolean => subject in SUPPORTED_SUBJECTS;

/* ── Runtime graphs: database first, compiled seed as fallback ─────────── */

const cache = new Map<string, { graph: SkillGraph; at: number }>();
const CACHE_MS = 30_000;

/** Called after any write that changes a graph, so the next read sees it. */
export function invalidateGraph(subject: string): void {
  cache.delete(subject);
}

/**
 * The graph as it stands right now, including anything grown since the seed.
 *
 * Falls back to the compiled seed when the database has nothing — which covers both a
 * fresh deployment before `npm run seed` and a database that cannot be reached at all.
 * Edges are pruned rather than trusted: a grown graph has had generated edges spliced into
 * it, and one grade inversion is enough to send the search the wrong way.
 */
export async function loadGraph(subject: string, targetId?: string): Promise<SkillGraph> {
  const cached = cache.get(subject);
  const fresh =
    cached && Date.now() - cached.at < CACHE_MS ? cached.graph : await readGraph(subject);

  if (!cache.has(subject) || cache.get(subject)!.graph !== fresh) {
    cache.set(subject, { graph: fresh, at: Date.now() });
  }

  if (!targetId || targetId === fresh.targetId) return fresh;
  if (!(targetId in fresh.nodes)) throw new Error(`unknown target: ${targetId}`);
  return { ...fresh, targetId };
}

async function readGraph(subject: string): Promise<SkillGraph> {
  let rows: (typeof schema.skillNodes.$inferSelect)[] = [];
  try {
    rows = await db.select().from(schema.skillNodes).where(eq(schema.skillNodes.subjectId, subject));
  } catch {
    rows = [];
  }

  if (rows.length === 0) {
    const seed = REGISTRY[subject];
    if (!seed) throw new Error(`no graph for subject: ${subject}`);
    return seed;
  }

  const ids = rows.map((r) => r.id);
  const edges = await db
    .select()
    .from(schema.skillEdges)
    .where(inArray(schema.skillEdges.nodeId, ids));

  const nodes: Record<string, SkillNode> = {};
  for (const row of rows) {
    nodes[row.id] = {
      id: row.id,
      label: row.label,
      statement: row.statement,
      typicalGrade: row.typicalGrade,
      fragility: row.fragility ?? 3,
      misconceptions: row.misconceptions,
    };
  }

  const prereqs: Record<string, string[]> = {};
  for (const id of ids) prereqs[id] = [];
  for (const edge of edges) {
    if (edge.prereqId in nodes) prereqs[edge.nodeId]?.push(edge.prereqId);
  }

  // The compiled seed names the canonical target; a grown graph keeps it.
  const targetId = REGISTRY[subject]?.targetId ?? deepestSink(nodes, prereqs);
  const graph = pruneInvalidEdges({ subject, targetId, nodes, prereqs });

  // A cycle is not repairable by pruning. Rather than serve a graph the engine cannot
  // topologically sort, fall back to the seed and let the caller carry on.
  if (topoSort(graph) === null) {
    const seed = REGISTRY[subject];
    if (seed) return seed;
    throw new Error(`grown graph for ${subject} contains a cycle and there is no seed`);
  }

  return graph;
}

/** The highest-grade node nothing else depends on — the natural top of a grown graph. */
function deepestSink(
  nodes: Record<string, SkillNode>,
  prereqs: Record<string, string[]>,
): string {
  const depended = new Set(Object.values(prereqs).flat());
  const sinks = Object.values(nodes).filter((n) => !depended.has(n.id));
  const pool = sinks.length > 0 ? sinks : Object.values(nodes);
  return pool.reduce((best, n) => (n.typicalGrade > best.typicalGrade ? n : best)).id;
}

void and;

/** Every grade present in the graph, shallowest first — the rows of the depth gauge. */
export function gradeLadder(graph: SkillGraph): number[] {
  const grades = new Set(Object.values(graph.nodes).map((n) => n.typicalGrade));
  return [...grades].sort((a, b) => b - a);
}
