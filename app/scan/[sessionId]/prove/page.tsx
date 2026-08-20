import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { ProveCard } from "@/components/ProveCard";
import { submitProof } from "@/app/actions/prove";
import { replayScan } from "@/lib/session";
import { SEED_QUESTIONS } from "@/data/seed/questions";

export const dynamic = "force-dynamic";

/**
 * The same question. Not a similar one.
 *
 * Handing back a fresh problem of the same type would prove they can do that type. Handing
 * back the exact question they failed at the start proves something about them, and it is
 * the only moment in the product where the loop visibly closes.
 */
export default async function ProveScreen({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  const scan = await replayScan(sessionId);
  if (!scan) notFound();

  const { session, state, step } = scan;
  const seed = SEED_QUESTIONS.find((q) => q.question === session.seedQuestion);

  const steps = await db
    .select()
    .from(schema.repairSteps)
    .where(eq(schema.repairSteps.sessionId, sessionId));

  const root = step.kind === "fracture" ? state.graph.nodes[step.rootId] : undefined;
  const years = step.kind === "fracture" ? step.years : 0;

  if (session.status === "proved") {
    return (
      <Sealed
        sessionId={sessionId}
        question={session.seedQuestion}
        patched={steps.length}
        years={years}
        rootLabel={root?.label ?? "the root idea"}
      />
    );
  }

  if (!seed) notFound();

  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center px-6 py-16">
      <p className="eyebrow text-drill">Prove it</p>
      <h1 className="font-display mt-5 text-2xl leading-snug font-semibold">
        The question you failed at the start. Same question.
      </h1>
      <p className="text-ink-muted mt-4 text-sm">
        {steps.length} concepts rebuilt, the deepest {years} years back.
      </p>

      <ProveCard
        sessionId={sessionId}
        question={session.seedQuestion}
        options={seed.proveOptions.map(({ id, text }) => ({ id, text }))}
        action={submitProof}
      />
    </main>
  );
}

function Sealed({
  sessionId,
  question,
  patched,
  years,
  rootLabel,
}: {
  sessionId: string;
  question: string;
  patched: number;
  years: number;
  rootLabel: string;
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center px-6 py-16">
      <p className="eyebrow text-healed">Fracture sealed</p>

      <h1 className="font-display mt-5 text-[clamp(2rem,6vw,3rem)] leading-tight font-extrabold text-balance">
        You used to get this wrong.
      </h1>

      <p className="border-healed bg-panel mt-8 border-l-2 py-4 pl-5 font-mono text-[15px] leading-relaxed whitespace-pre-wrap">
        {question}
      </p>

      <dl className="border-hairline mt-8 grid grid-cols-3 gap-6 border-y py-5 font-mono text-xs">
        <div>
          <dt className="text-ink-faint">rebuilt</dt>
          <dd className="text-healed mt-1 text-lg">{patched} concepts</dd>
        </div>
        <div>
          <dt className="text-ink-faint">deepest</dt>
          <dd className="text-healed mt-1 text-lg">{years} years back</dd>
        </div>
        <div>
          <dt className="text-ink-faint">root</dt>
          <dd className="text-ink mt-1 text-[13px] leading-snug">{rootLabel}</dd>
        </div>
      </dl>

      <p className="text-ink-muted mt-8 max-w-lg leading-relaxed">
        Nothing about this question changed. What changed is that the idea holding it up is
        no longer the version you learned by accident in grade {Math.max(1, 12 - years)}.
      </p>

      <div className="mt-10 flex flex-wrap gap-4">
        <Link
          href="/scan"
          className="bg-ink text-void hover:bg-drill rounded-sm px-6 py-3 text-sm font-semibold transition-colors"
        >
          Scan another question
        </Link>
        <Link
          href={`/scan/${sessionId}/fracture`}
          className="text-ink-faint hover:text-ink-muted self-center text-sm transition-colors"
        >
          See the fracture again
        </Link>
      </div>
    </main>
  );
}
