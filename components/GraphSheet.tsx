import type { Belief, SkillGraph } from "@/lib/scan-engine/types";

/**
 * The whole prerequisite graph, laid out by bed.
 *
 * This is the only screen in the product where a learner can see it, and it is behind a
 * link labelled "technical view" for exactly that reason — rule one is hide the tree, show
 * the drill, and the first prototype broke it by rendering this on the scan screen. Here it
 * earns its place: after the diagnosis, seeing forty-two concepts and the five the scan
 * actually asked about is what makes the search legible.
 */
export function GraphSheet({
  graph,
  belief,
  asked,
  rootId,
  path,
}: {
  graph: SkillGraph;
  belief: Belief;
  asked: readonly string[];
  rootId?: string;
  path: readonly string[];
}) {
  const beds = [...new Set(Object.values(graph.nodes).map((n) => n.typicalGrade))].sort(
    (a, b) => b - a,
  );
  const askedSet = new Set(asked);
  const pathSet = new Set(path);

  return (
    <div className="border-rule border-x border-b">
      {beds.map((grade) => {
        const nodes = Object.values(graph.nodes)
          .filter((n) => n.typicalGrade === grade)
          .sort((a, b) => a.label.localeCompare(b.label));

        return (
          <div key={grade} className="border-rule flex items-stretch border-t">
            <span
              className="bg-paper-deep border-rule label text-ink-mid flex w-11 shrink-0 items-center justify-center border-r"
              style={{ backgroundColor: `var(--color-bed-${grade})` }}
            >
              <span className="border-rule bg-paper border px-1 py-0.5">
                {String(grade).padStart(2, "0")}
              </span>
            </span>

            <ul className="flex flex-wrap gap-1.5 p-2">
              {nodes.map((node) => {
                const isRoot = node.id === rootId;
                const wasAsked = askedSet.has(node.id);
                const onPath = pathSet.has(node.id);
                const held = (belief.own[node.id] ?? 0.5) > 0.7;

                return (
                  <li
                    key={node.id}
                    title={`${node.label} — P(hold) ${Math.round((belief.own[node.id] ?? 0) * 100)}%`}
                    className={`flex items-center gap-1.5 border px-2 py-1 font-mono text-[10px] leading-tight ${
                      isRoot
                        ? "border-fracture bg-fracture text-paper font-bold"
                        : onPath
                          ? "border-rule bg-ochre/40 text-ink"
                          : wasAsked
                            ? "border-rule bg-paper-raised text-ink"
                            : "border-hairline text-ink-faint"
                    }`}
                  >
                    {wasAsked && !isRoot && (
                      <span className="text-rust" aria-hidden="true">
                        ●
                      </span>
                    )}
                    {node.label}
                    {!wasAsked && !isRoot && (
                      <span className="opacity-50" aria-hidden="true">
                        {held ? "" : "·"}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
