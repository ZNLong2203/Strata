import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { ProveCard } from "@/components/ProveCard";
import { submitProof } from "@/app/actions/prove";
import { replayScan } from "@/lib/session";
import { SEED_QUESTIONS } from "@/data/seed/questions";
import { Sheet } from "@/components/Sheet";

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
    <Sheet
      stage="prove"
      sessionId={sessionId}
      back={{ href: `/scan/${sessionId}/repair`, label: "Repair" }}
      sheetRef={`Log ${sessionId.slice(0, 6).toUpperCase()}`}
    >
      <p className="label text-rust">Prove it</p>
      <h1 className="display mt-4 text-2xl leading-snug font-semibold sm:text-[1.9rem]">
        The question you failed at the start. Same question.
      </h1>
      <p className="text-ink-mid mt-3 text-[15px]">
        {steps.length} concepts rebuilt, the deepest {years} years back.
      </p>

      <ProveCard
        sessionId={sessionId}
        question={session.seedQuestion}
        options={seed.proveOptions.map(({ id, text }) => ({ id, text }))}
        action={submitProof}
      />
    </Sheet>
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
    <Sheet stage="prove" sheetRef={`Log ${sessionId.slice(0, 6).toUpperCase()}`}>
      <p className="label text-moss">Fracture sealed</p>

      <h1 className="display mt-4 text-[clamp(2rem,6vw,3rem)] leading-[1.02] font-extrabold">
        You used to get this wrong.
      </h1>

      <p className="border-moss bg-paper-raised mt-7 border-l-4 py-4 pl-5 font-mono text-[15px] leading-relaxed whitespace-pre-wrap">
        {question}
      </p>

      <dl className="border-rule mt-7 grid grid-cols-3 gap-6 border-y py-4">
        {[
          ["Rebuilt", `${patched} concepts`],
          ["Deepest", `${years} years back`],
          ["Root", rootLabel],
        ].map(([term, value]) => (
          <div key={term}>
            <dt className="label text-ink-faint">{term}</dt>
            <dd className="display mt-1 text-[15px] leading-snug font-semibold">{value}</dd>
          </div>
        ))}
      </dl>

      <p className="text-ink-mid mt-7 max-w-lg text-[16px] leading-relaxed">
        Nothing about this question changed. What changed is that the idea holding it up is
        no longer the version you learned by accident in grade {Math.max(1, 12 - years)}.
      </p>

      <div className="mt-9 flex flex-wrap items-center gap-5">
        <Link
          href="/scan"
          className="display border-rule bg-rule text-paper hover:bg-rust border-2 px-7 py-3 text-sm font-bold tracking-wide uppercase transition-colors"
        >
          Scan another question
        </Link>
        <Link
          href={`/scan/${sessionId}/fracture`}
          className="label text-ink-faint hover:text-ink transition-colors"
        >
          See the fracture again
        </Link>
      </div>
    </Sheet>
  );
}
