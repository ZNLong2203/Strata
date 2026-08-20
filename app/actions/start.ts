"use server";

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db, schema } from "@/lib/db";
import { locateQuestion, NotSchoolwork, OutOfScope } from "@/lib/content/locate";
import { ContentUnavailable } from "@/lib/content/client";
import { readMarkedWork, ACCEPTED_TYPES, MAX_UPLOAD_BYTES } from "@/lib/content/read-homework";
import { getGraph } from "@/lib/graphs";
import { seedQuestionById } from "@/data/seed/questions";

const COOKIE = "strata_sid";

async function anonId(): Promise<string> {
  const jar = await cookies();
  const existing = jar.get(COOKIE)?.value;
  if (existing) return existing;

  const fresh = randomUUID();
  jar.set(COOKIE, fresh, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 90,
  });
  return fresh;
}

export type StartState = { error?: string; hint?: string };

/**
 * Start a scan from a question the student typed or pasted.
 *
 * This is what makes the tool usable rather than demonstrable. The five seeded questions
 * are a doorway for someone who arrived without their homework; this is the door everyone
 * else uses.
 */
export async function startFromText(
  _previous: StartState,
  formData: FormData,
): Promise<StartState> {
  const question = String(formData.get("question") ?? "").trim();
  const studentAnswer = String(formData.get("studentAnswer") ?? "").trim() || undefined;

  if (question.length < 5) {
    return { error: "Paste the question you got wrong — a line or two is enough." };
  }
  if (question.length > 2000) {
    return { error: "That is a lot. One question is enough to work from." };
  }

  let sessionId: string;
  try {
    sessionId = await beginScan({ question, studentAnswer });
  } catch (error) {
    return describe(error);
  }
  redirect(`/scan/${sessionId}`);
}

/**
 * Start a scan from a photo of marked work.
 *
 * The honest entry point. Nobody types an integral into a diagnostic tool at eleven at
 * night — they have a picture of a test with red marks on it, and what they cannot do is
 * work out what those marks mean.
 */
export async function startFromPhoto(
  _previous: StartState,
  formData: FormData,
): Promise<StartState> {
  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Pick a photo of your marked work." };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { error: "That image is over 8 MB. A normal phone photo is well under." };
  }
  if (!ACCEPTED_TYPES.includes(file.type)) {
    return { error: "That file type is not supported — send a JPEG, PNG or WebP." };
  }

  let sessionId: string;
  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const read = await readMarkedWork({
      data: buffer.toString("base64"),
      mimeType: file.type,
    });

    if (read.wrong.length === 0) {
      return {
        error: "Nothing on that page looks marked wrong.",
        hint: "Strata starts from a question you got wrong — try a page with corrections on it, or type the question instead.",
      };
    }

    // The most confidently-wrong question. Choosing for them beats a disambiguation screen
    // at the moment they are least inclined to make a decision.
    const first = read.wrong[0]!;
    sessionId = await beginScan({ question: first.question, studentAnswer: first.studentAnswer });
  } catch (error) {
    return describe(error);
  }
  redirect(`/scan/${sessionId}`);
}

/** The zero-friction doorway: a curated question, no model call anywhere on the path. */
export async function startFromSeedQuestion(formData: FormData) {
  const questionId = String(formData.get("questionId") ?? "");
  const seed = seedQuestionById(questionId);
  if (!seed) throw new Error(`unknown seed question: ${questionId}`);

  const graph = getGraph(seed.subject, seed.targetNodeId);
  const sessionId = randomUUID();

  await db.insert(schema.sessions).values({
    id: sessionId,
    anonId: await anonId(),
    subjectId: seed.subject,
    targetNodeId: seed.targetNodeId,
    seedQuestion: seed.question,
    learnerGrade: graph.nodes[seed.targetNodeId]?.typicalGrade ?? seed.grade,
    status: "scanning",
  });

  redirect(`/scan/${sessionId}`);
}

async function beginScan(args: { question: string; studentAnswer?: string }): Promise<string> {
  const located = await locateQuestion({
    question: args.question,
    studentAnswer: args.studentAnswer,
  });

  const sessionId = randomUUID();
  await db.insert(schema.sessions).values({
    id: sessionId,
    anonId: await anonId(),
    subjectId: located.subject,
    targetNodeId: located.targetNodeId,
    seedQuestion: args.question,
    learnerGrade: located.graph.nodes[located.targetNodeId]?.typicalGrade ?? 12,
    status: "scanning",
  });

  return sessionId;
}

/** Every failure a student can cause gets a sentence they can act on. */
function describe(error: unknown): StartState {
  if (error instanceof OutOfScope) {
    return {
      error: `Strata does not cover ${error.subjectLabel.toLowerCase()} yet.`,
      hint: "It goes deep on mathematics and computer science rather than thinly across everything — the graphs behind those two were built and reviewed by hand.",
    };
  }
  if (error instanceof NotSchoolwork) {
    return {
      error: "That does not look like a question from schoolwork.",
      hint: "Paste a maths or programming question you got wrong — working, diagram or code included.",
    };
  }
  if (error instanceof ContentUnavailable) {
    return {
      error: "Could not read that just now.",
      hint: "Try again, or pick one of the questions below — those run without needing anything external.",
    };
  }
  // Anything unexpected is still a failed scan from the student's side, and the seeded
  // questions always work, so send them there rather than to an error page.
  console.error("[strata] start failed", error);
  return {
    error: "Something went wrong starting that scan.",
    hint: "The questions below always work — they need nothing external at all.",
  };
}
