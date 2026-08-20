import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { buildRepairPlan, completeRepairStep } from "@/app/actions/repair";
import { RepairStep, type RepairLesson } from "@/components/RepairStep";
import { DrillGauge } from "@/components/DrillGauge";
import { gradeLadder } from "@/lib/graphs";
import { replayScan } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * Rebuild upward, one layer at a time.
 *
 * One step on screen, never a list. A student who has just been told their foundation
 * gave way five years ago does not need to see "4 remaining" at that moment — the
 * remaining count is the reason people close the tab. The depth gauge climbing back up
 * carries the progress instead, and it reads as repair rather than as a queue.
 */
export default async function RepairScreen({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  const scan = await replayScan(sessionId);
  if (!scan) notFound();

  const { state, step } = scan;
  if (step.kind !== "fracture") redirect(`/scan/${sessionId}/fracture`);

  await buildRepairPlan(sessionId);

  const steps = await db
    .select()
    .from(schema.repairSteps)
    .where(eq(schema.repairSteps.sessionId, sessionId))
    .orderBy(asc(schema.repairSteps.order));

  const current = steps.find((s) => !s.passed);
  if (!current) redirect(`/scan/${sessionId}/prove`);

  const node = state.graph.nodes[current.nodeId];
  const lesson = decodeLesson(current);
  const sealed = steps.filter((s) => s.passed).length;

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl items-center gap-16 px-6 py-16 max-lg:flex-col max-lg:items-stretch">
      <div className="flex-1">
        <RepairStep
          lesson={lesson}
          stepIndex={current.order}
          totalSteps={steps.length}
          nodeLabel={node?.label ?? current.nodeId}
          grade={node?.typicalGrade ?? 0}
          sessionId={sessionId}
          stepId={current.id}
          action={completeRepairStep}
        />

        <Link
          href={`/scan/${sessionId}/fracture`}
          className="text-ink-faint hover:text-ink-muted mt-10 inline-block text-sm transition-colors"
        >
          ← Back to the fracture
        </Link>
      </div>

      <DrillGauge
        grades={gradeLadder(state.graph)}
        currentGrade={node?.typicalGrade ?? null}
        visited={steps
          .filter((s) => s.passed)
          .map((s) => ({
            grade: state.graph.nodes[s.nodeId]?.typicalGrade ?? 0,
            correct: true,
          }))}
        phase="healing"
        fractureGrade={state.graph.nodes[step.rootId]?.typicalGrade}
        className="border-hairline bg-panel/60 w-52 shrink-0 rounded-sm border p-4 max-lg:w-full"
      />

      <span className="sr-only">
        {sealed} of {steps.length} layers sealed
      </span>
    </main>
  );
}

/**
 * The lesson is stored inside `simParams` under double-underscore keys rather than in
 * their own columns — a deliberate shortcut so a schema change is not needed every time
 * the lesson shape moves. The decoding is defensive because a half-authored step must
 * still render something a student can act on.
 */
function decodeLesson(row: typeof schema.repairSteps.$inferSelect): RepairLesson {
  const params = (row.simParams ?? {}) as Record<string, unknown>;
  const {
    __predictQuestion,
    __predictOptions,
    __predictAnswerIndex,
    __checkQuestion,
    ...simParams
  } = params;

  const options = Array.isArray(__predictOptions)
    ? __predictOptions.map(String).slice(0, 3)
    : [];

  return {
    reframe: row.reframe,
    simTemplate: row.simTemplate ?? "",
    simParams,
    predictQuestion:
      typeof __predictQuestion === "string"
        ? __predictQuestion
        : "What do you expect to happen here?",
    predictOptions: options.length === 3 ? options : ["More", "Less", "No change"],
    predictAnswerIndex:
      typeof __predictAnswerIndex === "number" ? __predictAnswerIndex : 0,
    checkQuestion:
      typeof __checkQuestion === "string" ? __checkQuestion : "Say it back in your own words.",
  };
}
