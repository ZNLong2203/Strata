import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { authorProbe } from "@/lib/content/probe-author";
import { ContentUnavailable } from "@/lib/content/client";
import { renderMath } from "@/lib/math";
import { loadGraph } from "@/lib/graphs";
import type { ProbeFormat } from "@/lib/scan-engine/types";

export type PresentableProbe = {
  id: string;
  nodeId: string;
  format: ProbeFormat;
  prompt: string;
  /** `prompt` with its maths typeset. Rendered here so KaTeX never reaches the browser. */
  promptHtml: string;
  code?: string;
  choices?: { id: string; text: string; html: string; misconceptionId?: string }[];
  answerId?: string;
  acceptable?: string[];
};

/** Attach typeset markup to whatever a probe is about to show a learner. */
function present(probe: Omit<PresentableProbe, "promptHtml" | "choices"> & {
  choices?: { id: string; text: string; misconceptionId?: string }[];
}): PresentableProbe {
  return {
    ...probe,
    promptHtml: renderMath(probe.prompt),
    choices: probe.choices?.map((c) => ({ ...c, html: renderMath(c.text) })),
  };
}

/**
 * Fetch a probe, authoring one only if the database has none.
 *
 * Order matters. Reviewed probes come first, which is what keeps the demo path free of
 * model calls: every seeded node already has one stored, so a scan on a seeded subject
 * never reaches the authoring branch. Authoring exists to widen subject coverage, not to
 * serve the common case — and if it fails, the caller gets a clear failure rather than a
 * half-formed question.
 */
export async function getProbe(
  nodeId: string,
  format: ProbeFormat,
  subject = "math",
): Promise<PresentableProbe> {
  const [stored] = await db
    .select()
    .from(schema.probes)
    .where(and(eq(schema.probes.nodeId, nodeId), eq(schema.probes.format, format)))
    .limit(1);

  if (stored) {
    return present({
      id: stored.id,
      nodeId: stored.nodeId,
      format: stored.format,
      prompt: stored.prompt,
      code: stored.code ?? undefined,
      choices: stored.choices ?? undefined,
      answerId: stored.answerId ?? undefined,
      acceptable: stored.acceptable ?? undefined,
    });
  }

  // Fall back to the other format before authoring — a stored multiple-choice probe is
  // better than a freshly generated short-answer one, even though it guesses more.
  const [alternate] = await db
    .select()
    .from(schema.probes)
    .where(eq(schema.probes.nodeId, nodeId))
    .limit(1);

  if (alternate) {
    return present({
      id: alternate.id,
      nodeId: alternate.nodeId,
      format: alternate.format,
      prompt: alternate.prompt,
      code: alternate.code ?? undefined,
      choices: alternate.choices ?? undefined,
      answerId: alternate.answerId ?? undefined,
      acceptable: alternate.acceptable ?? undefined,
    });
  }

  if (process.env.STRATA_OFFLINE === "1") {
    throw new ContentUnavailable(`no stored probe for ${nodeId} and offline mode is on`);
  }

  const authored = await authorProbe({ graph: await loadGraph(subject), nodeId, format });
  const id = `${nodeId}--${format}--live`;

  if (authored.format === "mcq") {
    await db
      .insert(schema.probes)
      .values({
        id,
        nodeId,
        format: "mcq",
        prompt: authored.probe.prompt,
        code: authored.probe.code,
        choices: authored.probe.choices,
        answerId: authored.probe.answerId,
        reviewed: false,
      })
      .onConflictDoNothing();
    return present({ id, nodeId, format: "mcq", ...authored.probe });
  }

  const acceptable = authored.probe.acceptable.map((a) => a.trim().toLowerCase());
  await db
    .insert(schema.probes)
    .values({
      id,
      nodeId,
      format: "short",
      prompt: authored.probe.prompt,
      code: authored.probe.code,
      acceptable,
      reviewed: false,
    })
    .onConflictDoNothing();
  return present({ id, nodeId, format: "short", prompt: authored.probe.prompt, code: authored.probe.code, acceptable });
}

/** Which nodes already have a stored probe — feeds probe quality in the selector. */
export async function probeCoverage(): Promise<Set<string>> {
  const rows = await db.select({ nodeId: schema.probes.nodeId }).from(schema.probes);
  return new Set(rows.map((r) => r.nodeId));
}
