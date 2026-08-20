"use server";

import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getProbe } from "@/lib/probes";
import { persistOutcome, recordObservation, replayScan } from "@/lib/session";

/**
 * Take back the last answer.
 *
 * People misclick, and on a screen that deliberately withholds right-or-wrong feedback they
 * cannot tell a misclick from a wrong answer afterwards — so without this a slip is
 * permanent and silently corrupts the diagnosis.
 *
 * It is one deleted row. Scan state is replayed from the observation list rather than
 * stored, so removing the last one rewinds the belief network, the posterior and the choice
 * of next question exactly, with nothing to keep in sync.
 */
export async function undoLastAnswer(formData: FormData) {
  const sessionId = String(formData.get("sessionId") ?? "");

  const rows = await db
    .select({ id: schema.observations.id, order: schema.observations.order })
    .from(schema.observations)
    .where(eq(schema.observations.sessionId, sessionId))
    .orderBy(desc(schema.observations.order))
    .limit(1);

  const last = rows[0];
  if (last) {
    await db.delete(schema.observations).where(eq(schema.observations.id, last.id));
    // The scan may have concluded on that answer; rewind the verdict with it.
    await db
      .update(schema.sessions)
      .set({ status: "scanning", rootNodeId: null, rootConfidence: null })
      .where(eq(schema.sessions.id, sessionId));
  }

  redirect(`/scan/${sessionId}`);
}

export async function submitAnswer(formData: FormData) {
  const sessionId = String(formData.get("sessionId") ?? "");
  const probeId = String(formData.get("probeId") ?? "");
  const nodeId = String(formData.get("nodeId") ?? "");
  const answer = String(formData.get("answer") ?? "").trim();
  const latencyMs = Number(formData.get("latencyMs") ?? 0) || undefined;

  const scan = await replayScan(sessionId);
  if (!scan) redirect("/scan");
  const { session, state } = scan;
  if (state.status !== "scanning") redirect(`/scan/${sessionId}/fracture`);

  const probe = await getProbe(nodeId, probeId.endsWith("--short") ? "short" : "mcq", session.subjectId);

  // Grading happens on the server. The correct answer is never sent to the browser —
  // otherwise a curious judge reading the page source grades their own diagnosis.
  // "I don't know" is an answer, not an absence of one.
  const declined = answer === "__unsure__";

  let correct: boolean;
  let chosenMisconceptionId: string | undefined;
  let optionCount: number | undefined;

  if (declined) {
    correct = false;
    optionCount = probe.choices?.length;
  } else if (probe.format === "short") {
    const normalised = answer.toLowerCase().replace(/\s+/g, " ");
    correct = (probe.acceptable ?? []).some((a) => a === normalised);
  } else {
    const choice = (probe.choices ?? []).find((c) => c.id === answer);
    correct = choice?.misconceptionId === undefined && choice !== undefined;
    chosenMisconceptionId = choice?.misconceptionId;
    optionCount = probe.choices?.length;
  }

  await recordObservation({
    sessionId,
    nodeId,
    probeId: probe.id,
    correct,
    optionCount,
    declined,
    chosenMisconceptionId,
    latencyMs,
  });

  const after = await replayScan(sessionId);
  if (!after) redirect("/scan");

  if (after.step.kind !== "probe") {
    await persistOutcome(sessionId);
    redirect(`/scan/${sessionId}/fracture`);
  }

  redirect(`/scan/${sessionId}`);
}
