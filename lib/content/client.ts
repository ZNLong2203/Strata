import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import * as z from "zod/v4";

import { repairJsonLatex } from "@/lib/math";

/**
 * Every model call in Strata goes through this one helper.
 *
 * Nothing in `lib/scan-engine/` may import from this module. The diagnosis — belief
 * network, probe selection, root search, repair planning — is deterministic and runs
 * with no network access. This layer only authors content: it widens subject coverage
 * and writes the words a learner reads. It never decides where the fracture is.
 */

/**
 * Every model call is counted, by day and by kind.
 *
 * Fire-and-forget: a failed count must never fail a scan. The numbers are read by
 * `npm run spend`, which exists so the difference between one-off authoring and per-user
 * cost is a fact rather than an impression.
 */
async function count(kind: string): Promise<void> {
  try {
    const { db, schema } = await import("@/lib/db");
    const { sql } = await import("drizzle-orm");
    const day = new Date().toISOString().slice(0, 10);
    await db
      .insert(schema.modelCalls)
      .values({ day, kind, calls: 1 })
      .onConflictDoUpdate({
        target: [schema.modelCalls.day, schema.modelCalls.kind],
        set: { calls: sql`${schema.modelCalls.calls} + 1` },
      });
  } catch {
    // Counting is diagnostics, not behaviour.
  }
}

let cached: GoogleGenAI | undefined;

function client(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new ContentUnavailable("GEMINI_API_KEY is not set");
  cached ??= new GoogleGenAI({ apiKey });
  return cached;
}

/** Thrown when content authoring is impossible. Callers fall back to seeded content. */
export class ContentUnavailable extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ContentUnavailable";
  }
}

export const MODELS = {
  /** Graph synthesis: hard, runs offline during seeding, nobody is waiting. */
  reasoning: "gemini-3.1-pro-preview",
  /** Probe and lesson authoring: easy, and a learner is watching the spinner. */
  fast: "gemini-3.5-flash",
  embedding: "gemini-embedding-2",
} as const;

type Effort = "low" | "high";

/**
 * Ask for a value matching a Zod schema and get it back typed.
 *
 * The schema is declared once and used twice — converted to JSON Schema to constrain
 * generation, then re-parsed on the way back. Constrained decoding makes malformed
 * output unlikely; it does not make it impossible, and a probe with three options
 * instead of four would corrupt the guess rate the belief update depends on.
 */
export async function structured<T extends z.ZodType>(args: {
  /** Held byte-stable across calls so the provider's implicit prefix cache can hit. */
  system: string;
  /** Everything that varies between calls belongs here, never in `system`. */
  user: string;
  schema: T;
  effort?: Effort;
  retries?: number;
  /** What this call is for, so spend can be attributed rather than guessed at. */
  kind?: string;
}): Promise<z.infer<T>> {
  const { system, user, schema, effort = "low", retries = 2, kind = "structured" } = args;
  const model = effort === "high" ? MODELS.reasoning : MODELS.fast;

  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      void count(attempt === 0 ? kind : `${kind}:retry`);
      const response = await client().models.generateContent({
        model,
        contents: user,
        config: {
          systemInstruction: system,
          responseMimeType: "application/json",
          responseJsonSchema: z.toJSONSchema(schema, { target: "draft-7" }),
          thinkingConfig: {
            thinkingLevel: effort === "high" ? ThinkingLevel.HIGH : ThinkingLevel.LOW,
          },
        },
      });

      const text = response.text;
      if (!text) throw new Error("empty response");
      return schema.parse(repairJsonLatex(JSON.parse(text))) as z.infer<T>;
    } catch (error) {
      lastError = error;
      // Constrained decoding rarely fails, but a schema violation or a transient 5xx is
      // worth one more try before falling back to seeded content.
      if (attempt < retries) await sleep(400 * 2 ** attempt);
    }
  }

  throw new ContentUnavailable(
    `structured generation failed after ${retries + 1} attempts: ${String(lastError)}`,
  );
}

/** Unit-length embedding, for merging near-duplicate nodes out of generated graphs. */
export async function embed(text: string): Promise<number[]> {
  void count("embed");
  const response = await client().models.embedContent({
    model: MODELS.embedding,
    contents: text,
  });
  const values = response.embeddings?.[0]?.values;
  if (!values) throw new ContentUnavailable("embedding returned no vector");
  return values;
}

/**
 * The text a node is embedded as.
 *
 * Label and statement together, always. Statements are often notation — `quotient-rule`
 * reads "d/dx (u/v) = (u′v − uv′)/v²" — and a student's question arrives as prose, so
 * embedding the statement alone scored a question about the quotient rule at 0.6 against
 * the quotient rule itself and the graph grew a duplicate of a node it already had. The
 * label carries the words; the statement carries the meaning. Both or neither.
 */
export function nodeText(node: { label: string; statement: string }): string {
  return `${node.label}. ${node.statement}`;
}

export function cosine(a: readonly number[], b: readonly number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    dot += a[i]! * b[i]!;
    na += a[i]! * a[i]!;
    nb += b[i]! * b[i]!;
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom === 0 ? 0 : dot / denom;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
