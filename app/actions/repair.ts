"use server";

import { and, asc, eq, inArray } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema } from "@/lib/db";
import { authorLesson } from "@/lib/content/lesson-author";
import { ContentUnavailable } from "@/lib/content/client";
import { replayScan } from "@/lib/session";
import { authorProveOptions } from "@/lib/content/prove-author";
import { getGraph } from "@/lib/graphs";
import { SEED_QUESTIONS } from "@/data/seed/questions";
import type { GeneratedLesson } from "@/lib/content/schemas";

/**
 * Build every repair step up front, in parallel, and store them.
 *
 * Authoring per step would put a three-second pause between each screen, right where the
 * student is meant to be building momentum. One wait at the start is a different
 * experience from four waits in the middle, and it is also the only version that survives
 * a refresh — the steps are in the database, not in a component's state.
 */
export async function buildRepairPlan(sessionId: string): Promise<void> {
  const scan = await replayScan(sessionId);
  if (!scan || scan.step.kind !== "fracture") return;

  const existing = await db
    .select({ id: schema.repairSteps.id })
    .from(schema.repairSteps)
    .where(eq(schema.repairSteps.sessionId, sessionId));
  if (existing.length > 0) return;

  const { state, step } = scan;
  const path = step.path;
  const targetLabel = state.graph.nodes[state.graph.targetId]?.label ?? "the question you failed";

  // Which wrong idea the student actually revealed at each node, where we captured one.
  const revealed = new Map(
    state.observations
      .filter((o) => o.chosenMisconceptionId)
      .map((o) => [o.nodeId, o.chosenMisconceptionId!]),
  );

  // A lesson is written against a concept and a specific wrong idea about it, not against
  // a person, so two students who fail the same node the same way should get the same
  // lesson rather than each paying to have it written again. Before this cache existed,
  // 37 sessions had authored 25 lessons covering 10 distinct concepts.
  const keys = path.map((nodeId) => ({ nodeId, misconceptionId: revealed.get(nodeId) ?? "" }));
  const cached = await db
    .select()
    .from(schema.lessons)
    .where(inArray(schema.lessons.nodeId, path.length > 0 ? [...path] : [""]));

  const hit = new Map(cached.map((row) => [`${row.nodeId}::${row.misconceptionId}`, row]));

  const lessons = await Promise.allSettled(
    path.map((nodeId, index) => {
      const key = `${nodeId}::${keys[index]!.misconceptionId}`;
      const stored = hit.get(key);
      if (stored) {
        return Promise.resolve({
          reframe: stored.reframe,
          simTemplate: (stored.simTemplate ?? "none") as GeneratedLesson["simTemplate"],
          ...(stored.simParams as Omit<GeneratedLesson, "reframe" | "simTemplate">),
        } as GeneratedLesson);
      }
      return authorLesson({
        graph: state.graph,
        nodeId,
        misconceptionId: revealed.get(nodeId),
        targetLabel,
        stepIndex: index,
        totalSteps: path.length,
      });
    }),
  );

  // Write back only what was freshly authored.
  const fresh = path
    .map((nodeId, index) => ({ nodeId, index, key: `${nodeId}::${keys[index]!.misconceptionId}` }))
    .filter(({ key, index }) => !hit.has(key) && lessons[index]?.status === "fulfilled")
    .map(({ nodeId, index }) => {
      const lesson = (lessons[index] as PromiseFulfilledResult<GeneratedLesson>).value;
      const { reframe, simTemplate, ...rest } = lesson;
      return {
        nodeId,
        misconceptionId: keys[index]!.misconceptionId,
        reframe,
        simTemplate,
        simParams: rest as Record<string, unknown>,
      };
    });

  if (fresh.length > 0) {
    await db.insert(schema.lessons).values(fresh).onConflictDoNothing();
  }

  const rows = path.map((nodeId, index) => {
    const result = lessons[index];
    const lesson: GeneratedLesson | undefined =
      result?.status === "fulfilled" ? result.value : undefined;
    const node = state.graph.nodes[nodeId];

    return {
      id: `${sessionId}--${index}`,
      sessionId,
      nodeId,
      order: index,
      // A step that could not be authored still names the idea, rather than vanishing and
      // leaving a gap in the chain the student was just shown.
      reframe: lesson?.reframe ?? node?.statement ?? nodeId,
      simTemplate: lesson?.simTemplate ?? null,
      simParams: (lesson ?? null) && {
        ...lesson!.simParams,
        __predictQuestion: lesson!.predictQuestion,
        __predictOptions: lesson!.predictOptions,
        __predictAnswerIndex: lesson!.predictAnswerIndex,
        __checkQuestion: lesson!.checkQuestion,
        __checkAnswer: lesson!.checkAnswer,
      },
      passed: false,
    };
  });

  await db.insert(schema.repairSteps).values(rows).onConflictDoNothing();

  await db
    .update(schema.sessions)
    .set({ status: "repairing" })
    .where(eq(schema.sessions.id, sessionId));
}

export async function completeRepairStep(formData: FormData) {
  const sessionId = String(formData.get("sessionId") ?? "");
  const stepId = String(formData.get("stepId") ?? "");

  await db
    .update(schema.repairSteps)
    .set({ passed: true })
    .where(and(eq(schema.repairSteps.id, stepId), eq(schema.repairSteps.sessionId, sessionId)));

  const remaining = await db
    .select({ id: schema.repairSteps.id, passed: schema.repairSteps.passed })
    .from(schema.repairSteps)
    .where(eq(schema.repairSteps.sessionId, sessionId))
    .orderBy(asc(schema.repairSteps.order));

  if (remaining.every((step) => step.passed)) {
    await prepareProof(sessionId);
    redirect(`/scan/${sessionId}/prove`);
  }
  redirect(`/scan/${sessionId}/repair`);
}

/**
 * Write the Prove options now, in the action, rather than while rendering the page.
 *
 * Generating content as a side effect of a render is the mistake underneath a bug that
 * only appeared in production: the page streamed its loading shell, the model call never
 * finished, and nothing was ever stored — while the same code took seven seconds and worked
 * on a laptop. A page render should read; an action can take its time.
 *
 * Failure is not fatal. Prove falls back to generating on demand, and past that to handing
 * the question back to be worked on paper.
 */
async function prepareProof(sessionId: string): Promise<void> {
  const [session] = await db
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.id, sessionId))
    .limit(1);

  if (!session || session.proveOptions?.length) return;

  const curated =
    SEED_QUESTIONS.find((q) => q.id === session.seedQuestionId) ??
    SEED_QUESTIONS.find((q) => q.question === session.seedQuestion);

  try {
    const options = curated
      ? curated.proveOptions.map(({ id, text, correct }) => ({ id, text, correct }))
      : await authorProveOptions({
          question: session.seedQuestion,
          rootStatement: session.rootNodeId
            ? getGraph(session.subjectId).nodes[session.rootNodeId]?.statement
            : undefined,
        });

    await db
      .update(schema.sessions)
      .set({ proveOptions: options, seedQuestionId: curated?.id ?? null })
      .where(eq(schema.sessions.id, sessionId));
  } catch (error) {
    console.error("[strata] could not prepare the proof", error);
  }
}

export { ContentUnavailable };
