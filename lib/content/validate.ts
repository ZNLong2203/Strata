import type { GeneratedProbe, GeneratedShortProbe } from "./schemas";
import type { SkillNode } from "@/lib/scan-engine/types";

export type ProbeIssue =
  | { kind: "no-correct-answer" }
  | { kind: "multiple-correct" }
  | { kind: "answer-id-missing"; answerId: string }
  | { kind: "duplicate-misconception"; misconceptionId: string }
  | { kind: "unknown-misconception"; misconceptionId: string }
  | { kind: "duplicate-choice-text"; text: string };

/**
 * Constrained decoding guarantees the shape of a probe, not its meaning. These checks
 * catch the failures that survive a valid schema — and every one of them corrupts the
 * diagnosis rather than merely looking untidy.
 *
 * The duplicate-misconception check is the important one. If two distractors embody the
 * same wrong idea, the learner's choice stops identifying which idea they hold, and the
 * repair lesson loses the thing it is written against.
 */
/**
 * Constrained decoding fills optional fields far more readily than it omits them, so the
 * correct option frequently arrives tagged `"none"` or `""` rather than untagged. Treat
 * those as absent before judging the probe — rejecting a perfectly good question over a
 * sentinel string wastes a generation and, at seed time, silently leaves nodes uncovered.
 */
const SENTINELS = new Set(["", "none", "null", "n/a", "na", "correct", "undefined"]);

export function normaliseProbe(probe: GeneratedProbe): GeneratedProbe {
  return {
    ...probe,
    choices: probe.choices.map((choice) => {
      const id = choice.misconceptionId?.trim().toLowerCase();
      return id === undefined || SENTINELS.has(id)
        ? { id: choice.id, text: choice.text }
        : choice;
    }),
  };
}

export function validateProbe(node: SkillNode, probe: GeneratedProbe): ProbeIssue[] {
  const issues: ProbeIssue[] = [];
  const known = new Set(node.misconceptions.map((m) => m.id));

  const correct = probe.choices.filter((c) => c.misconceptionId === undefined);
  if (correct.length === 0) issues.push({ kind: "no-correct-answer" });
  if (correct.length > 1) issues.push({ kind: "multiple-correct" });

  if (!probe.choices.some((c) => c.id === probe.answerId)) {
    issues.push({ kind: "answer-id-missing", answerId: probe.answerId });
  }

  const seenMisconception = new Set<string>();
  for (const choice of probe.choices) {
    const id = choice.misconceptionId;
    if (id === undefined) continue;
    if (!known.has(id)) issues.push({ kind: "unknown-misconception", misconceptionId: id });
    if (seenMisconception.has(id)) issues.push({ kind: "duplicate-misconception", misconceptionId: id });
    seenMisconception.add(id);
  }

  const seenText = new Set<string>();
  for (const choice of probe.choices) {
    const key = choice.text.trim().toLowerCase();
    if (seenText.has(key)) issues.push({ kind: "duplicate-choice-text", text: choice.text });
    seenText.add(key);
  }

  return issues;
}

export function validateShortProbe(probe: GeneratedShortProbe): ProbeIssue[] {
  const seen = new Set<string>();
  const issues: ProbeIssue[] = [];
  for (const answer of probe.acceptable) {
    const key = answer.trim().toLowerCase();
    if (seen.has(key)) issues.push({ kind: "duplicate-choice-text", text: answer });
    seen.add(key);
  }
  return issues;
}
