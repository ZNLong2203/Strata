import Link from "next/link";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { Sheet } from "@/components/Sheet";
import { Typeset } from "@/components/Typeset";
import { loadGraph } from "@/lib/graphs";

export const dynamic = "force-dynamic";

const COHORT = "demo-class";

/**
 * What a class looks like from above.
 *
 * A diagnosis is useful to one student. The same diagnosis across a room is useful to a
 * teacher in a way nothing else here is: it turns "some of them are struggling" into "nine
 * of them broke at the same grade-6 idea, and none of them will be helped by re-teaching
 * this week's chapter".
 *
 * These are real scans. Simulated students, but run through the actual engine with the
 * actual stored probes, and stored with whatever it concluded — including the ones it
 * placed on a neighbouring concept. Inventing the numbers would make this a mockup.
 */
export default async function TeacherView() {
  const sessions = await db
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.anonId, COHORT));

  if (sessions.length === 0) return <NoCohort />;

  const graph = await loadGraph("math");
  const observations = await db.select().from(schema.observations);
  const bySession = new Map(sessions.map((s) => [s.id, s]));

  const fractured = sessions.filter((s) => s.rootNodeId);
  const solid = sessions.length - fractured.length;

  // ── Where the fractures sit ──────────────────────────────────────────
  const byNode = new Map<string, number>();
  const byGrade = new Map<number, number>();
  for (const session of fractured) {
    const node = graph.nodes[session.rootNodeId!];
    if (!node) continue;
    byNode.set(session.rootNodeId!, (byNode.get(session.rootNodeId!) ?? 0) + 1);
    byGrade.set(node.typicalGrade, (byGrade.get(node.typicalGrade) ?? 0) + 1);
  }

  const ranked = [...byNode.entries()].sort((a, b) => b[1] - a[1]);

  /**
   * The headline counts a *band*, not a node, and that is where the precision actually is.
   *
   * Placing a fracture on the exact concept is right about 65% of the time; placing it on
   * the right bed is right about 90%. A teacher does not need to know whether it was "a
   * fraction is a division" or "division as sharing" — they need to know that nine of their
   * students broke somewhere in grade five and six fractions, which is both the more
   * reliable claim and the more useful one.
   */
  const bandOf = (grade: number) => Math.floor(grade / 2) * 2;
  const byBand = new Map<number, number>();
  for (const session of fractured) {
    const node = graph.nodes[session.rootNodeId!];
    if (!node) continue;
    const band = bandOf(node.typicalGrade);
    byBand.set(band, (byBand.get(band) ?? 0) + 1);
  }
  const topBand = [...byBand.entries()].sort((a, b) => b[1] - a[1])[0];

  /** The commonest concept inside that band — the thing to actually teach. */
  const inBand = ranked.filter(
    ([id]) => topBand && bandOf(graph.nodes[id]?.typicalGrade ?? -9) === topBand[0],
  );
  const leader = inBand[0] ?? ranked[0];
  const leaderNode = leader ? graph.nodes[leader[0]] : undefined;

  const grades = [...new Set(Object.values(graph.nodes).map((n) => n.typicalGrade))].sort(
    (a, b) => b - a,
  );
  const peak = Math.max(1, ...byGrade.values());

  // Which wrong idea each fracture was actually built on.
  const misconceptionsFor = (nodeId: string): [string, number][] => {
    const counts = new Map<string, number>();
    for (const observation of observations) {
      if (observation.nodeId !== nodeId || !observation.chosenMisconceptionId) continue;
      if (bySession.get(observation.sessionId)?.anonId !== COHORT) continue;
      counts.set(
        observation.chosenMisconceptionId,
        (counts.get(observation.chosenMisconceptionId) ?? 0) + 1,
      );
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2);
  };

  const share = leader ? Math.round((leader[1] / sessions.length) * 100) : 0;
  const yearsBack = leaderNode
    ? (graph.nodes[graph.targetId]?.typicalGrade ?? 12) - leaderNode.typicalGrade
    : 0;

  return (
    <Sheet wide back={{ href: "/", label: "Home" }} sheetRef={`Cohort · ${sessions.length} students`}>
      <p className="label text-rust">Classroom</p>

      <h1 className="display mt-4 text-[clamp(1.75rem,4.5vw,2.6rem)] leading-[1.1] font-semibold">
        {topBand ? (
          <>
            {topBand[1]} of {sessions.length} broke in{" "}
            <span className="text-fracture">
              grade {topBand[0]}–{topBand[0] + 1}
            </span>
            .
          </>
        ) : (
          <>No shared fracture in this cohort.</>
        )}
      </h1>

      {leaderNode && (
        <p className="text-ink-mid mt-5 max-w-2xl text-[17px] leading-relaxed">
          Most of them on the same idea: “<Typeset text={leaderNode.statement} />” — normally taught{" "}
          {yearsBack} years before the material they are failing now. Re-teaching this
          week&apos;s chapter will not reach any of them.
        </p>
      )}

      <div className="mt-9 grid gap-10 lg:grid-cols-[minmax(0,15rem)_1fr] lg:gap-14">
        {/* ── Where the fractures sit ───────────────────────────────── */}
        <section>
          <h2 className="label text-ink-faint border-rule border-b pb-1.5">
            Fractures by bed
          </h2>
          <ol className="border-rule mt-2.5 border-x border-b">
            {grades.map((grade) => {
              const count = byGrade.get(grade) ?? 0;
              return (
                <li
                  key={grade}
                  className="border-rule flex h-8 items-center gap-2 border-t px-2"
                  style={{ backgroundColor: `var(--color-bed-${grade})` }}
                >
                  <span className="border-rule bg-paper flex h-5 w-6 shrink-0 items-center justify-center border font-mono text-[10px] tabular-nums">
                    {String(grade).padStart(2, "0")}
                  </span>
                  <span className="relative h-3 flex-1">
                    {count > 0 && (
                      <span
                        className="bg-fracture absolute inset-y-0 left-0"
                        style={{ width: `${(count / peak) * 100}%` }}
                      />
                    )}
                  </span>
                  <span
                    className={`w-5 text-right font-mono text-[11px] tabular-nums ${
                      count > 0 ? "text-ink font-bold" : "text-ink-faint"
                    }`}
                  >
                    {count || "·"}
                  </span>
                </li>
              );
            })}
          </ol>
          <p className="label text-ink-faint mt-2">
            {solid} of {sessions.length} had no fracture beneath them
          </p>
        </section>

        {/* ── What broke, and how ───────────────────────────────────── */}
        <section>
          <h2 className="label text-ink-faint border-rule border-b pb-1.5">
            What broke, and the wrong idea behind it
          </h2>

          <ul className="mt-3 flex flex-col gap-3">
            {ranked.slice(0, 6).map(([nodeId, count]) => {
              const node = graph.nodes[nodeId];
              const misconceptions = misconceptionsFor(nodeId);
              return (
                <li key={nodeId} className="border-hairline bg-paper-raised border-2 p-4">
                  <div className="flex items-baseline justify-between gap-4">
                    <Typeset as="p" className="display text-[16px] font-semibold" text={node?.label ?? nodeId} />
                    <p className="label text-ink-faint shrink-0">
                      {count} student{count === 1 ? "" : "s"} · grade {node?.typicalGrade}
                    </p>
                  </div>
                  <Typeset as="p" className="text-ink-mid mt-1.5 text-[14px]" text={node?.statement ?? ""} />
                  {misconceptions.length > 0 && (
                    <ul className="border-hairline mt-3 flex flex-col gap-1 border-t pt-2.5">
                      {misconceptions.map(([id, n]) => (
                        <li key={id} className="text-ink-faint font-mono text-[11.5px]">
                          <span className="text-rust">{n}×</span>{" "}
                          <Typeset text={node?.misconceptions.find((m) => m.id === id)?.text ?? id} />
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <p className="text-ink-faint border-hairline mt-10 max-w-3xl border-t pt-5 text-[13px] leading-relaxed">
        These are real scans of a simulated cohort — the engine, the stored probes and the
        noise are all real, and every verdict is stored as it came out, including the ones
        placed on a neighbouring concept. Aggregating invented numbers would make this a
        mockup of a feature rather than the feature.{" "}
        <Link href="/scan" className="text-rust hover:underline">
          Run a scan yourself →
        </Link>
      </p>
    </Sheet>
  );
}

function NoCohort() {
  return (
    <Sheet sheetRef="Classroom">
      <p className="label text-ink-faint">Classroom</p>
      <h1 className="display mt-4 text-2xl font-semibold">No cohort loaded.</h1>
      <p className="text-ink-mid mt-4 max-w-md">
        Run <code className="font-mono text-[14px]">npm run seed:classroom</code> to scan a
        demo cohort through the engine.
      </p>
    </Sheet>
  );
}
