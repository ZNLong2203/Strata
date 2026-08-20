import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Sheet } from "@/components/Sheet";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { buildRepairPlan, completeRepairStep } from "@/app/actions/repair";
import { RepairStep, type RepairLesson } from "@/components/RepairStep";
import { DrillGauge } from "@/components/DrillGauge";
import { gradeLadder } from "@/lib/graphs";
import { replayScan } from "@/lib/session";
import { renderMath } from "@/lib/math";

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
    <Sheet
      stage="repair"
      wide
      sessionId={sessionId}
      back={{ href: `/scan/${sessionId}/fracture`, label: "Fracture" }}
      sheetRef={`Log ${sessionId.slice(0, 6).toUpperCase()}`}
    >
      <div className="flex flex-col gap-10 lg:flex-row lg:items-start lg:gap-14">
        <div className="min-w-0 flex-1">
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

          {/* Was faint uppercase mono and read as a caption rather than a control — the
              only way back from the longest screen in the product needs to look clickable. */}
          <Link
            href={`/scan/${sessionId}/fracture`}
            className="border-hairline text-ink-mid hover:border-rule hover:text-ink mt-10 inline-flex items-center gap-2 border-2 px-4 py-2 text-[14px] font-medium transition-colors"
          >
            <span aria-hidden="true">←</span> Back to the fracture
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
          className="w-[12.5rem] shrink-0 max-lg:w-full max-lg:max-w-[12.5rem]"
        />

        <span className="sr-only">
          {sealed} of {steps.length} beds sealed
        </span>
      </div>
    </Sheet>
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

  const predictOptions = options.length === 3 ? options : ["More", "Less", "No change"];

  return {
    simTemplate: row.simTemplate ?? "",
    simParams,
    predictAnswerIndex: typeof __predictAnswerIndex === "number" ? __predictAnswerIndex : 0,
    reframeHtml: renderMath(row.reframe),
    predictQuestionHtml: renderMath(
      typeof __predictQuestion === "string"
        ? __predictQuestion
        : "What do you expect to happen here?",
    ),
    predictOptionsHtml: predictOptions.map(renderMath),
    checkQuestionHtml: renderMath(
      typeof __checkQuestion === "string" ? __checkQuestion : "Say it back in your own words.",
    ),
  };
}
