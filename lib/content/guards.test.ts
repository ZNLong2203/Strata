import { describe, expect, it } from "vitest";
import { csRecursionGraph } from "@/data/seed/cs-recursion";
import { mathCalculusGraph } from "@/data/seed/math-calculus";
import { cosine, nodeText } from "./client";
import { descendantsOf } from "./graph-utils";
import { normaliseProbe, validateProbe } from "./validate";
import type { GeneratedProbe } from "./schemas";
import type { SkillNode } from "@/lib/scan-engine/types";

/**
 * The content layer's guards, tested without touching a model.
 *
 * Everything here is a pure function standing between generated output and the diagnosis,
 * and each one exists because of a specific failure that survived a valid schema. Those are
 * exactly the cases worth pinning down: constrained decoding guarantees shape, never
 * meaning, and a probe that is well-formed and wrong corrupts the belief update silently.
 */

const node: SkillNode = {
  id: "frac-is-division",
  label: "A fraction is a division",
  statement: "The fraction bar IS a division sign.",
  typicalGrade: 6,
  fragility: 5,
  misconceptions: [
    { id: "three-pieces", text: "3/4 means three small pieces" },
    { id: "bar-separates", text: "The bar just separates two numbers" },
    { id: "only-below-one", text: "A fraction cannot be bigger than 1" },
  ],
};

const probe = (choices: GeneratedProbe["choices"]): GeneratedProbe => ({
  prompt: "Which means the same as 3/4?",
  choices,
  answerId: "A",
});

describe("probe validation", () => {
  it("accepts a probe whose distractors each name a different known misconception", () => {
    expect(
      validateProbe(
        node,
        probe([
          { id: "A", text: "3 divided by 4" },
          { id: "B", text: "three little pieces", misconceptionId: "three-pieces" },
          { id: "C", text: "3 next to 4", misconceptionId: "bar-separates" },
        ]),
      ),
    ).toEqual([]);
  });

  it("rejects two distractors built on the same wrong idea", () => {
    // The failure this exists for: with only one documented misconception the author reused
    // it across three options, and the learner's choice stopped identifying anything.
    const issues = validateProbe(
      node,
      probe([
        { id: "A", text: "3 divided by 4" },
        { id: "B", text: "three pieces", misconceptionId: "three-pieces" },
        { id: "C", text: "three parts", misconceptionId: "three-pieces" },
      ]),
    );
    expect(issues).toContainEqual({ kind: "duplicate-misconception", misconceptionId: "three-pieces" });
  });

  it("rejects a misconception the node does not have", () => {
    const issues = validateProbe(
      node,
      probe([
        { id: "A", text: "3 divided by 4" },
        { id: "B", text: "?", misconceptionId: "invented-on-the-spot" },
      ]),
    );
    expect(issues).toContainEqual({
      kind: "unknown-misconception",
      misconceptionId: "invented-on-the-spot",
    });
  });

  it("rejects a probe with no correct answer, and one with two", () => {
    expect(
      validateProbe(node, probe([
        { id: "A", text: "a", misconceptionId: "three-pieces" },
        { id: "B", text: "b", misconceptionId: "bar-separates" },
      ])),
    ).toContainEqual({ kind: "no-correct-answer" });

    expect(
      validateProbe(node, probe([
        { id: "A", text: "a" },
        { id: "B", text: "b" },
        { id: "C", text: "c", misconceptionId: "three-pieces" },
      ])),
    ).toContainEqual({ kind: "multiple-correct" });
  });

  it("treats a sentinel misconception id as absent", () => {
    // Constrained decoding fills optional fields far more readily than it omits them, so
    // the correct option arrives tagged "none" rather than untagged. Rejecting a good probe
    // over that wasted six nodes' coverage during seeding.
    for (const sentinel of ["none", "None", "", "n/a", "correct"]) {
      const raw = probe([
        { id: "A", text: "3 divided by 4", misconceptionId: sentinel },
        { id: "B", text: "three pieces", misconceptionId: "three-pieces" },
      ]);
      expect(validateProbe(node, normaliseProbe(raw)), sentinel).toEqual([]);
    }
  });

  it("keeps a real misconception id through normalisation", () => {
    const cleaned = normaliseProbe(
      probe([
        { id: "A", text: "3 divided by 4" },
        { id: "B", text: "three pieces", misconceptionId: "three-pieces" },
      ]),
    );
    expect(cleaned.choices[1]?.misconceptionId).toBe("three-pieces");
  });
});

describe("probe isolation", () => {
  it("bans everything built on the node being tested", () => {
    // A fractions probe that needs algebra makes a wrong answer ambiguous, and the bisect
    // then walks off in the wrong direction.
    const banned = descendantsOf(mathCalculusGraph, "frac-is-division");
    expect(banned.has("frac-arithmetic")).toBe(true);
    expect(banned.has("integration-by-parts")).toBe(true);
    expect(banned.has("div-as-partition")).toBe(false); // beneath it, not above
    expect(banned.has("frac-is-division")).toBe(false);
  });

  it("bans nothing for a node at the top of the graph", () => {
    expect(descendantsOf(csRecursionGraph, "recursion").size).toBe(0);
  });
});

describe("embedding text", () => {
  it("carries the label as well as the statement", () => {
    // Statements are often notation. Embedding one alone scored a question about the
    // quotient rule at 0.6 against the quotient rule itself, and the graph grew a duplicate
    // of a node it already had.
    const text = nodeText(mathCalculusGraph.nodes["quotient-rule"]!);
    expect(text).toContain("quotient");
    expect(text).toContain(mathCalculusGraph.nodes["quotient-rule"]!.statement);
  });

  it("scores identical vectors at 1 and orthogonal ones at 0", () => {
    expect(cosine([1, 0, 1], [1, 0, 1])).toBeCloseTo(1);
    expect(cosine([1, 0], [0, 1])).toBeCloseTo(0);
    expect(cosine([0, 0], [1, 1])).toBe(0);
  });
});
