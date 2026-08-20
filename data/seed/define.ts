import type { SkillGraph, SkillNode } from "@/lib/scan-engine/types";

/**
 * Compact authoring format for hand-written seed graphs.
 *
 *   [ id, label, grade, statement, prerequisites, misconceptions ]
 *
 * Seed graphs are written and reviewed by hand rather than generated. They are what
 * the demo path reads, and their labels are what a learner sees on the fracture
 * screen — the wording matters more than the coverage.
 */
export type Row = [
  id: string,
  label: string,
  grade: number,
  statement: string,
  prereqs: string[],
  misconceptions: [id: string, text: string][],
];

export function defineGraph(subject: string, targetId: string, rows: Row[]): SkillGraph {
  const nodes: Record<string, SkillNode> = {};
  const prereqs: Record<string, string[]> = {};

  for (const [id, label, grade, statement, pre, misc] of rows) {
    nodes[id] = {
      id,
      label,
      statement,
      typicalGrade: grade,
      misconceptions: misc.map(([mid, text]) => ({ id: mid, text })),
    };
    prereqs[id] = pre;
  }

  return { subject, targetId, nodes, prereqs };
}
