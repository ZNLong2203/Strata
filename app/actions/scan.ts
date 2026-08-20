"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getProbe } from "@/lib/probes";
import { recordObservation, replayScan } from "@/lib/session";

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
  let correct: boolean;
  let chosenMisconceptionId: string | undefined;
  let optionCount: number | undefined;

  if (probe.format === "short") {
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
    chosenMisconceptionId,
    latencyMs,
  });

  const after = await replayScan(sessionId);
  if (!after) redirect("/scan");

  if (after.step.kind === "fracture") {
    await db
      .update(schema.sessions)
      .set({
        status: "found",
        rootNodeId: after.step.rootId,
        rootConfidence: after.step.confidence,
      })
      .where(eq(schema.sessions.id, sessionId));
    redirect(`/scan/${sessionId}/fracture`);
  }

  if (after.step.kind === "solid") {
    await db
      .update(schema.sessions)
      .set({ status: "solid" })
      .where(eq(schema.sessions.id, sessionId));
    redirect(`/scan/${sessionId}/fracture`);
  }

  redirect(`/scan/${sessionId}`);
}
