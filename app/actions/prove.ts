"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema } from "@/lib/db";
import { SEED_QUESTIONS } from "@/data/seed/questions";

export async function submitProof(formData: FormData) {
  const sessionId = String(formData.get("sessionId") ?? "");
  const answer = String(formData.get("answer") ?? "");

  const [session] = await db
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.id, sessionId))
    .limit(1);
  if (!session) redirect("/scan");

  // Graded against the options stored on the session, so a typed question and a curated one
  // are checked the same way — and so the answer key never reaches the browser.
  const options =
    session.proveOptions ??
    SEED_QUESTIONS.find(
      (q) => q.id === session.seedQuestionId || q.question === session.seedQuestion,
    )?.proveOptions;

  const correct = options?.find((o) => o.id === answer)?.correct === true;

  // A wrong answer here is not a failure state. The repair steps still stand, and being
  // sent back to the fracture to walk them again is more use than a red cross.
  if (!correct) redirect(`/scan/${sessionId}/prove?missed=1`);

  await db
    .update(schema.sessions)
    .set({ status: "proved" })
    .where(eq(schema.sessions.id, sessionId));

  redirect(`/scan/${sessionId}/prove`);
}
