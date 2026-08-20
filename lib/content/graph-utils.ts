import { successorIndex } from "@/lib/scan-engine/graph";
import type { SkillGraph } from "@/lib/scan-engine/types";

/** Everything that builds on `v`, transitively. The ban list for probe authoring. */
export function descendantsOf(g: SkillGraph, v: string): Set<string> {
  const successors = successorIndex(g);
  const seen = new Set<string>();
  const stack = [...(successors[v] ?? [])];
  while (stack.length > 0) {
    const w = stack.pop()!;
    if (seen.has(w)) continue;
    seen.add(w);
    stack.push(...(successors[w] ?? []));
  }
  return seen;
}
