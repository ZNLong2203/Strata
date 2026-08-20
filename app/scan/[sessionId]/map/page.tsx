import Link from "next/link";
import { notFound } from "next/navigation";
import { GraphSheet } from "@/components/GraphSheet";
import { Sheet } from "@/components/Sheet";
import { replayScan } from "@/lib/session";
import { rootScore } from "@/lib/scan-engine/select";
import { candidateSet } from "@/lib/scan-engine/graph";

export const dynamic = "force-dynamic";

const SUBJECT_LABELS: Record<string, string> = { math: "Mathematics", cs: "Computer science" };

/**
 * The technical view — what the engine actually did.
 *
 * Every other screen hides the machinery on purpose. This one exists because the single
 * most common objection to a project like this is "isn't it just a language model?", and
 * the honest answer is a trace: forty-two candidates, six questions, entropy falling, a
 * posterior, and a note saying which layers called a model and which did not.
 */
export default async function MapScreen({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  const scan = await replayScan(sessionId);
  if (!scan) notFound();
  const { session, state, step } = scan;

  const rootId = step.kind === "fracture" ? step.rootId : undefined;
  const path = step.kind === "fracture" ? step.path : [];
  const scores = rootScore(state.graph, state.belief, state.rootPosterior, state.baseline);

  const ranked = Object.entries(scores)
    .filter(([id]) => id !== "__none__")
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);
  const top = ranked[0]?.[1] ?? 1;

  const probes = state.observations.filter((o) => o.nodeId !== state.graph.targetId);
  const entropy = state.entropyTrace;

  return (
    <Sheet
      wide
      sessionId={sessionId}
      subject={SUBJECT_LABELS[session.subjectId]}
      back={{ href: `/scan/${sessionId}/fracture`, label: "Fracture" }}
      sheetRef={`Log ${sessionId.slice(0, 6).toUpperCase()} · Technical`}
    >
      <p className="label text-rust">Technical view</p>
      <h1 className="display mt-4 text-2xl leading-snug font-semibold sm:text-[1.9rem]">
        {probes.length} questions, {candidateSet(state.graph).length - 1} candidates.
      </h1>
      <p className="text-ink-mid mt-3 max-w-2xl text-[15px]">
        The search narrowed the field by roughly{" "}
        {entropy.length > 1
          ? ((entropy[0]! - entropy.at(-1)!) / Math.max(0.001, entropy[0]!) * 100).toFixed(0)
          : "0"}
        % of its starting uncertainty. Everything below is deterministic — the same answers
        always produce this same trace.
      </p>

      {/* ── A · the graph ───────────────────────────────────────────── */}
      <section className="mt-9">
        <h2 className="label text-ink-faint border-rule border-b pb-1.5">
          A · Prerequisite graph
        </h2>
        <div className="mt-2 overflow-x-auto">
          <GraphSheet
            graph={state.graph}
            belief={state.belief}
            asked={state.asked}
            rootId={rootId}
            path={path}
          />
        </div>
        <ul className="label text-ink-faint mt-2 flex flex-wrap gap-x-5 gap-y-1">
          <li>
            <span className="text-rust">●</span> probed
          </li>
          <li>
            <span className="bg-ochre/40 border-rule mr-1 inline-block h-2 w-3 border align-middle" />
            repair path
          </li>
          <li>
            <span className="bg-fracture mr-1 inline-block h-2 w-3 align-middle" /> root
          </li>
          <li>faint · never asked, never needed</li>
        </ul>
      </section>

      {/* ── B · the trace ───────────────────────────────────────────── */}
      <section className="mt-9">
        <h2 className="label text-ink-faint border-rule border-b pb-1.5">B · Scan trace</h2>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[34rem] border-collapse font-mono text-[12px]">
            <thead>
              <tr className="border-rule border-b">
                {["#", "Concept", "Bed", "Form", "Answer", "Entropy", "Δ"].map((h) => (
                  <th key={h} className="label text-ink-faint px-2 py-1.5 text-left">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {probes.map((probe, index) => {
                const before = entropy[index] ?? 0;
                const after = entropy[index + 1] ?? before;
                const delta = after - before;

                return (
                  <tr key={`${probe.nodeId}-${index}`} className="border-hairline border-b">
                    <td className="text-ink-faint px-2 py-1.5">{index + 1}</td>
                    <td className="px-2 py-1.5">{state.graph.nodes[probe.nodeId]?.label}</td>
                    <td className="text-ink-mid px-2 py-1.5 tabular-nums">
                      {String(state.graph.nodes[probe.nodeId]?.typicalGrade).padStart(2, "0")}
                    </td>
                    <td className="text-ink-mid px-2 py-1.5">{probe.format ?? "mcq"}</td>
                    <td className={`px-2 py-1.5 ${probe.correct ? "text-moss" : "text-fracture"}`}>
                      {probe.correct ? "correct" : "wrong"}
                      {probe.chosenMisconceptionId && (
                        <span className="text-ink-faint"> · {probe.chosenMisconceptionId}</span>
                      )}
                    </td>
                    <td className="text-ink-mid px-2 py-1.5 tabular-nums">{after.toFixed(2)}</td>
                    <td
                      className={`px-2 py-1.5 tabular-nums ${delta < 0 ? "text-moss" : "text-ink-faint"}`}
                    >
                      {delta >= 0 ? "+" : ""}
                      {delta.toFixed(2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-ink-faint mt-2 max-w-2xl text-[13px] leading-relaxed">
          Entropy is allowed to rise on a single surprising answer — that is ordinary
          Bayesian updating, not a bug. What is guaranteed is that every question was chosen
          to reduce it <em>in expectation</em>, which is the information gain the selector
          maximises.
        </p>
      </section>

      {/* ── C · the posterior ───────────────────────────────────────── */}
      <section className="mt-9">
        <h2 className="label text-ink-faint border-rule border-b pb-1.5">
          C · Final posterior over the fracture
        </h2>
        <ul className="mt-3 flex flex-col gap-1.5">
          {ranked.map(([id, score]) => (
            <li key={id} className="flex items-center gap-3">
              <span className="w-48 shrink-0 truncate font-mono text-[12px]">
                {state.graph.nodes[id]?.label ?? id}
              </span>
              <span className="border-hairline h-3.5 flex-1 border">
                <span
                  className={`block h-full ${id === rootId ? "bg-fracture" : "bg-ochre"}`}
                  style={{ width: `${Math.max(2, (score / top) * 100)}%` }}
                />
              </span>
              <span className="text-ink-mid w-12 shrink-0 text-right font-mono text-[11px] tabular-nums">
                {(score * 100).toFixed(1)}%
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* ── D · what ran ────────────────────────────────────────────── */}
      <section className="mt-9">
        <h2 className="label text-ink-faint border-rule border-b pb-1.5">D · What ran</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {[
            ["Graph synthesis", "model", "Built the prerequisite DAG. Guarded by cycle rejection, grade monotonicity and embedding dedupe. Seeded subjects use a reviewed graph, so this did not run today."],
            ["Belief network", "no model", "Weakest-link over the graph, updated by Bayesian Knowledge Tracing with the learning rate pinned to zero — this is a measurement, not a lesson."],
            ["Probe selection", "no model", "Entropy-greedy binary search over a partial order. git bisect, on a DAG, with noisy observations."],
            ["Probe authoring", "model", "Wrote the questions, every distractor a named misconception. Reviewed and stored ahead of time for seeded subjects."],
          ].map(([title, kind, body]) => (
            <div
              key={title}
              className={`border-2 p-3 ${kind === "no model" ? "border-moss bg-moss/10" : "border-hairline bg-paper-raised"}`}
            >
              <p className="label text-ink-faint">
                {title} · <span className={kind === "no model" ? "text-moss" : "text-rust"}>{kind}</span>
              </p>
              <p className="text-ink-mid mt-1.5 text-[13px] leading-relaxed">{body}</p>
            </div>
          ))}
        </div>
        <p className="text-ink-mid mt-4 max-w-2xl text-[15px]">
          Turn the language model off and the diagnosis still runs. With graphs and probes
          cached, everything above is pure TypeScript needing no network at all.
        </p>
      </section>

      <div className="border-hairline mt-10 flex flex-wrap items-center gap-5 border-t pt-6">
        <Link
          href={`/scan/${sessionId}/fracture`}
          className="display border-rule bg-rule text-paper hover:bg-rust border-2 px-6 py-2.5 text-sm font-bold tracking-wide uppercase transition-colors"
        >
          Back to the fracture
        </Link>
        <Link href="/scan" className="label text-ink-faint hover:text-ink transition-colors">
          Scan another question
        </Link>
      </div>
    </Sheet>
  );
}
