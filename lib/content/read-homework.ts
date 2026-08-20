import { GoogleGenAI } from "@google/genai";
import * as z from "zod/v4";
import { ContentUnavailable, MODELS } from "./client";

/**
 * Read a photo of marked schoolwork and pull out what the student got wrong.
 *
 * This is the entry point that matches how the problem actually arrives. Nobody types
 * "∫ x · eˣ dx" into a diagnostic tool at eleven at night — they have a photo of a test
 * with red marks on it, and the thing they cannot do is work out what the red marks mean.
 *
 * The instruction to ignore correct answers is load-bearing. A model given a whole marked
 * page will happily summarise all of it, and a scan started from a question the student
 * got *right* diagnoses nothing.
 */

const SYSTEM = `You read photographs of marked schoolwork — tests, homework, exercise books.

Find only the questions the student got WRONG. Wrong means crossed out, marked with an X,
circled in correction ink, given partial or zero marks, or corrected by the marker. Ignore
anything ticked, marked correct, or left unmarked.

Transcribe the question exactly as printed, including any equation or code. If the student
wrote an answer, transcribe that too, even when it is wrong or half-finished — what they
wrote is evidence about how they were thinking.

Write mathematics as LaTeX inside single dollars: $\\frac{x^2 + 3x}{x + 3}$, $x^2 - 9$,
$\\int x\\,dx$. It is typeset for the student, so a flat "(x^2 + 3x)/(x + 3)" is a worse
transcription of the same thing. Leave the words around it as words, and leave source code
as plain code — never LaTeX.

If the image is not marked schoolwork at all, return an empty list and say so.`;

const HomeworkSchema = z.object({
  subjectLabel: z.string().describe("The subject as it appears on the page, or your best read"),
  isSchoolwork: z.boolean(),
  wrong: z
    .array(
      z.object({
        question: z.string().describe("Transcribed exactly, including equations or code"),
        studentAnswer: z.string().describe("What they wrote, or an empty string"),
        skill: z.string().describe("The one skill this question tests"),
        confidence: z.number().min(0).max(1).describe("How sure you are it was marked wrong"),
      }),
    )
    .max(8),
});

export type MarkedQuestion = z.infer<typeof HomeworkSchema>["wrong"][number];

export async function readMarkedWork(args: {
  data: string;
  mimeType: string;
}): Promise<{ subjectLabel: string; wrong: MarkedQuestion[] }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new ContentUnavailable("GEMINI_API_KEY is not set");

  const ai = new GoogleGenAI({ apiKey });

  // Flash, not the reasoning model. Measured on a realistic marked page both picked out the
  // same single wrong question and ignored both correct ones, in about three seconds — so
  // the expensive model buys nothing here. Reading marks off a page is perception, not
  // reasoning.
  const response = await ai.models.generateContent({
    model: MODELS.fast,
    contents: [
      {
        role: "user",
        parts: [
          { inlineData: { mimeType: args.mimeType, data: args.data } },
          {
            text: "This is a photo of marked schoolwork. List only the questions the student got wrong.",
          },
        ],
      },
    ],
    config: {
      systemInstruction: SYSTEM,
      responseMimeType: "application/json",
      responseJsonSchema: z.toJSONSchema(HomeworkSchema, { target: "draft-7" }),
    },
  });

  const text = response.text;
  if (!text) throw new ContentUnavailable("the image could not be read");

  const parsed = HomeworkSchema.parse(JSON.parse(text));
  if (!parsed.isSchoolwork) {
    throw new ContentUnavailable("that photo does not look like marked schoolwork");
  }

  // A low-confidence read is worse than none: starting a scan from a question the student
  // actually got right produces a confident diagnosis of a gap that is not there.
  const wrong = parsed.wrong
    .filter((q) => q.confidence >= 0.5 && q.question.trim() !== "")
    .sort((a, b) => b.confidence - a.confidence);

  return { subjectLabel: parsed.subjectLabel, wrong };
}

/** Guard rails for what may be uploaded. Anything larger is a photo nobody needs to send. */
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
export const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/webp", "image/heic"];
