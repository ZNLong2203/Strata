import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { loadGraph } from "@/lib/graphs";
import { applyObservation, nextStep, startScan, type NextStep } from "@/lib/scan-engine";
import type { Observation, ScanState } from "@/lib/scan-engine/types";

/**
 * Scan state is never persisted — it is replayed.
 *
 * The engine is deterministic, so the same graph, the same learner grade and the same
 * ordered observations always reproduce the same beliefs, the same posterior and the same
 * next question. Storing eight rows and folding them is cheaper than serialising a belief
 * state per step, and it removes a whole class of bug where the stored snapshot and the
 * engine's own idea of the state drift apart after a code change.
 */
export async function replayScan(sessionId: string): Promise<{
  session: typeof schema.sessions.$inferSelect;
  state: ScanState;
  step: NextStep;
} | null> {
  const [session] = await db
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.id, sessionId))
    .limit(1);

  if (!session) return null;

  const rows = await db
    .select()
    .from(schema.observations)
    .where(eq(schema.observations.sessionId, sessionId))
    .orderBy(asc(schema.observations.order));

  // loadGraph, not getGraph: a scan started from a typed question may be targeting a node
  // that was synthesised minutes ago and exists only in the database.
  const graph = await loadGraph(session.subjectId, session.targetNodeId);
  let state = startScan(graph, session.learnerGrade);

  for (const row of rows) {
    const observation: Observation = {
      nodeId: row.nodeId,
      correct: row.correct,
      format: row.probeId.endsWith("--short") ? "short" : "mcq",
      optionCount: row.optionCount ?? undefined,
      chosenMisconceptionId: row.chosenMisconceptionId ?? undefined,
      latencyMs: row.latencyMs ?? undefined,
    };
    state = applyObservation(state, observation);
  }

  return { session, state, step: nextStep(state) };
}

export async function recordObservation(args: {
  sessionId: string;
  nodeId: string;
  probeId: string;
  correct: boolean;
  optionCount?: number;
  chosenMisconceptionId?: string;
  latencyMs?: number;
}): Promise<void> {
  const existing = await db
    .select({ order: schema.observations.order })
    .from(schema.observations)
    .where(eq(schema.observations.sessionId, args.sessionId));

  await db.insert(schema.observations).values({
    id: `${args.sessionId}--${existing.length}`,
    sessionId: args.sessionId,
    nodeId: args.nodeId,
    probeId: args.probeId,
    correct: args.correct,
    optionCount: args.optionCount,
    chosenMisconceptionId: args.chosenMisconceptionId,
    latencyMs: args.latencyMs,
    order: existing.length,
  });
}
