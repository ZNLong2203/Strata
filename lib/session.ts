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
  //
  // Graphs are mutable now — they grow, and near-duplicates get merged away — so a session
  // can outlive the node it was aimed at. That is a scan which can no longer be
  // reconstructed rather than an error to report, so it reads as "not found": the caller
  // gets null and shows the same page as a mistyped id, instead of an unstyled crash
  // halfway through someone's diagnosis.
  let graph;
  try {
    graph = await loadGraph(session.subjectId, session.targetNodeId);
  } catch {
    return null;
  }
  let state = startScan(graph, session.learnerGrade);

  for (const row of rows) {
    const observation: Observation = {
      nodeId: row.nodeId,
      correct: row.correct,
      format: row.probeId.endsWith("--short") ? "short" : "mcq",
      optionCount: row.optionCount ?? undefined,
      declined: row.declined,
      chosenMisconceptionId: row.chosenMisconceptionId ?? undefined,
      latencyMs: row.latencyMs ?? undefined,
    };
    state = applyObservation(state, observation);
  }

  return { session, state, step: nextStep(state) };
}

/**
 * Write the scan's verdict back onto the session.
 *
 * Shared rather than inlined in the answer action, because everything that drives a scan
 * has to leave the same trace: 49 sessions accumulated during testing with no stored
 * outcome at all, because the scripts recorded observations directly and only the browser
 * path wrote the result. Anything reading across sessions — the classroom view — saw
 * nothing.
 */
export async function persistOutcome(sessionId: string): Promise<void> {
  const scan = await replayScan(sessionId);
  if (!scan) return;

  if (scan.step.kind === "fracture") {
    await db
      .update(schema.sessions)
      .set({
        status: "found",
        rootNodeId: scan.step.rootId,
        rootConfidence: scan.step.confidence,
      })
      .where(eq(schema.sessions.id, sessionId));
    return;
  }

  if (scan.step.kind === "solid") {
    await db
      .update(schema.sessions)
      .set({ status: "solid", rootNodeId: null, rootConfidence: null })
      .where(eq(schema.sessions.id, sessionId));
  }
}

export async function recordObservation(args: {
  sessionId: string;
  nodeId: string;
  probeId: string;
  correct: boolean;
  optionCount?: number;
  declined?: boolean;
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
    declined: args.declined ?? false,
    chosenMisconceptionId: args.chosenMisconceptionId,
    latencyMs: args.latencyMs,
    order: existing.length,
  });
}
