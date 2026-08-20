"use server";

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db, schema } from "@/lib/db";
import { locateQuestion, NotSchoolwork, OutOfScope } from "@/lib/content/locate";
import { ContentUnavailable } from "@/lib/content/client";
import { readMarkedWork, ACCEPTED_TYPES, MAX_UPLOAD_BYTES } from "@/lib/content/read-homework";
import { getGraph } from "@/lib/graphs";
import { typesetPlain } from "@/lib/math";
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
 * Run the photo path on a sample page.
 *
 * Anyone evaluating this — a judge, someone who followed a link — almost certainly does not
 * have a marked quiz within reach, and the photo entry is the part of the product hardest
 * to take on trust. One click makes it demonstrable instead of describable, and it runs the
 * identical pipeline: the same read, the same extraction, the same locate.
 */
export async function startFromSample(
  _previous: StartState,
  _formData: FormData,
): Promise<StartState> {
  try {
    const bytes = await loadSampleImage();

    const read = await readMarkedWork({
      data: bytes.toString("base64"),
      mimeType: "image/jpeg",
    });
    const first = read.wrong[0];
    if (!first) return { error: "The sample could not be read just now. Try typing a question." };

    const sessionId = await beginScan({
      question: first.question,
      studentAnswer: first.studentAnswer,
    });
    redirect(`/scan/${sessionId}`);
  } catch (error) {
    if (error instanceof Error && error.message === "NEXT_REDIRECT") throw error;
    if (isRedirect(error)) throw error;
    return describe(error);
  }
}

/**
 * Fetch the sample over HTTP from this deployment's own origin.
 *
 * Not `readFile` from `public/`. That works locally and fails in production with ENOENT:
 * files in `public/` are served by the CDN and are *not* part of the serverless function's
 * filesystem, so the button worked on a laptop and died on the deployment — which is the
 * worst place for that difference to live. The CDN is serving the image anyway, so asking
 * for it is one code path that behaves identically everywhere.
 */
async function loadSampleImage(): Promise<Buffer> {
  const { headers } = await import("next/headers");
  const headerList = await headers();

  const host = headerList.get("x-forwarded-host") ?? headerList.get("host");
  const proto = headerList.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  if (!host) throw new SampleUnavailable();

  const response = await fetch(`${proto}://${host}/sample-quiz.jpg`, { cache: "force-cache" });
  if (!response.ok) throw new SampleUnavailable();

  return Buffer.from(await response.arrayBuffer());
}

class SampleUnavailable extends Error {
  constructor() {
    super("the sample image could not be loaded");
    this.name = "SampleUnavailable";
  }
}

/** `redirect()` works by throwing; rethrow that rather than reporting it as a failure. */
function isRedirect(error: unknown): boolean {
  return typeof error === "object" && error !== null && "digest" in error &&
    String((error as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT");
}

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
    seedQuestionId: seed.id,
    proveOptions: seed.proveOptions.map(({ id, text, correct }) => ({ id, text, correct })),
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

  // Typeset once, here. A question read off a photograph or typed by a student arrives as
  // "(x^2 + 3x)/(x + 3)", and nothing downstream can turn that into a fraction — the Prove
  // screen showed the source while its own generated options rendered properly. Converting
  // at the door means every later screen receives one shape.
  const question = typesetPlain(args.question);

  const sessionId = randomUUID();
  await db.insert(schema.sessions).values({
    id: sessionId,
    anonId: await anonId(),
    subjectId: located.subject,
    targetNodeId: located.targetNodeId,
    seedQuestion: question,
    learnerGrade: located.graph.nodes[located.targetNodeId]?.typicalGrade ?? 12,
    status: "scanning",
  });

  return sessionId;
}

/** Every failure a student can cause gets a sentence they can act on. */
function describe(error: unknown): StartState {
  if (error instanceof SampleUnavailable) {
    return {
      error: "The sample photo would not load.",
      hint: "Upload a photo of your own marked work, or type the question instead — both go through exactly the same pipeline.",
    };
  }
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
