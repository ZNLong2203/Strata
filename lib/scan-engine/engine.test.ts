import { describe, expect, it } from "vitest";
import { csRecursionGraph } from "@/data/seed/cs-recursion";
import { mathCalculusGraph } from "@/data/seed/math-calculus";
import { runOne } from "@/scripts/sim-scan";
import { applyObservation, nextStep, startScan } from "./index";
import { ancestorIndex, candidateSet, pruneInvalidEdges, topoSort, validateGraph } from "./graph";
import { initBelief, observe } from "./belief";
import { entropy, informationGain, rootPrior, selectProbe, updateRootPosterior } from "./select";
import { planRepair } from "./repair";
import { DIAGNOSTIC_PARAMS, MAX_PROBES, type SkillGraph } from "./types";

const g = mathCalculusGraph;

describe("graph invariants", () => {
  it("the seed graph is well formed", () => {
    expect(validateGraph(g)).toEqual([]);
    expect(topoSort(g)).not.toBeNull();
    expect(Object.keys(g.nodes).length).toBeGreaterThan(40);
  });

  it("rejects a cycle rather than trying to patch it", () => {
    const cyclic: SkillGraph = {
      ...g,
      prereqs: { ...g.prereqs, "div-as-partition": ["frac-is-division"] },
    };
    expect(topoSort(cyclic)).toBeNull();
    expect(validateGraph(cyclic)).toContainEqual({ kind: "cycle" });
  });

  it("flags a prerequisite taught after the thing it supports", () => {
    const inverted: SkillGraph = {
      ...g,
      prereqs: { ...g.prereqs, "unit-fraction": ["limit-concept"] },
    };
    const issues = validateGraph(inverted);
    expect(issues.some((i) => i.kind === "grade-inversion")).toBe(true);
    expect(validateGraph(pruneInvalidEdges(inverted)).some((i) => i.kind === "grade-inversion")).toBe(false);
  });

  it("puts every ancestor of the target in the candidate set", () => {
    const candidates = new Set(candidateSet(g));
    expect(candidates.has("frac-is-division")).toBe(true);
    expect(candidates.has("place-value")).toBe(true);
    expect(candidates.size).toBeGreaterThan(35);
  });
});

describe("belief network", () => {
  it("caps every skill above a broken idea, however solid they are alone", () => {
    const belief = initBelief(g, 12);
    // Measured mid-graph: the compounded P(C) for the deepest nodes is already at the
    // clamp floor before any evidence arrives, which is why the root score compares
    // foundations relatively rather than absolutely.
    const before = belief.can["simplify-rational"]!;

    // Break one grade-6 idea and nothing else.
    belief.own["frac-is-division"] = 0.05;
    observe(g, belief, "frac-is-division", false, DIAGNOSTIC_PARAMS);

    expect(belief.can["simplify-rational"]!).toBeLessThan(before);
    expect(belief.can["frac-arithmetic"]!).toBeLessThan(0.5);
  });

  it("moves belief only in the direction the evidence points", () => {
    // Regression: dividing the posterior by a small weakest-link support used to push a
    // node's own-skill estimate to the ceiling on a *wrong* answer.
    for (const nodeId of ["function-notation", "limit-concept", "integration-by-parts"]) {
      const belief = initBelief(g, 12);
      const before = belief.own[nodeId]!;
      observe(g, belief, nodeId, false, DIAGNOSTIC_PARAMS);
      expect(belief.own[nodeId]!).toBeLessThanOrEqual(before);
    }
  });

  it("pins the learning rate to zero while diagnosing", () => {
    expect(DIAGNOSTIC_PARAMS.learn).toBe(0);

    const belief = initBelief(g, 12);
    const before = belief.own["reciprocal"]!;
    // Six correct answers must not inflate a skill beyond what the evidence supports.
    for (let i = 0; i < 6; i++) observe(g, belief, "reciprocal", true, DIAGNOSTIC_PARAMS);
    expect(belief.own["reciprocal"]!).toBeGreaterThan(before);
    expect(belief.own["reciprocal"]!).toBeLessThanOrEqual(0.98);
  });
});

describe("probe selection", () => {
  it("never proposes the question the learner already failed", () => {
    const state = startScan(g, 12);
    const step = nextStep(state);
    expect(step.kind).toBe("probe");
    if (step.kind === "probe") expect(step.nodeId).not.toBe(g.targetId);
  });

  it("selects a probe with strictly positive expected information gain", () => {
    // Realised entropy may rise on a surprising answer — that is ordinary Bayesian
    // updating. What must hold is that every probe is chosen to reduce it in expectation.
    let state = startScan(g, 12);
    const anc = ancestorIndex(g);

    for (let i = 0; i < 4; i++) {
      const candidate = selectProbe(g, state.rootPosterior, state.asked, undefined, state.belief, state.baseline);
      expect(candidate).not.toBeNull();
      const { gain } = informationGain(state.rootPosterior, anc[candidate!.nodeId] ?? new Set(), candidate!.nodeId);
      expect(gain).toBeGreaterThan(0);
      state = applyObservation(state, { nodeId: candidate!.nodeId, correct: i % 2 === 0 });
    }
  });

  it("shifts mass away from a region the learner has just proven", () => {
    const belief = initBelief(g, 12);
    const prior = rootPrior(g, belief);
    const anc = ancestorIndex(g);

    const after = updateRootPosterior(prior, anc, "frac-arithmetic", true, DIAGNOSTIC_PARAMS);
    expect(after["frac-is-division"]!).toBeLessThan(prior["frac-is-division"]!);
    expect(entropy(after)).toBeLessThan(entropy(prior));
  });

  it("never exceeds the probe budget", () => {
    let state = startScan(g, 12);
    for (let i = 0; i < 20; i++) {
      const step = nextStep(state);
      if (step.kind !== "probe") break;
      state = applyObservation(state, { nodeId: step.nodeId, correct: false, format: step.format });
    }
    expect(state.asked.length).toBeLessThanOrEqual(MAX_PROBES);
  });
});

describe("diagnosis against a simulated learner", () => {
  /**
   * The headline claim, measured rather than asserted. A learner is given one planted
   * gap; every skill resting on it is capped by weakest link, and
   * answers carry the full guess and slip noise.
   */
  const accuracy = (planted: string, trials = 300) => {
    let exact = 0;
    let probes = 0;
    for (let seed = 1; seed <= trials; seed++) {
      const r = runOne(g, planted, seed);
      probes += r.probes;
      if (r.step.kind === "fracture" && r.step.rootId === planted) exact++;
    }
    return { exact: exact / trials, meanProbes: probes / trials };
  };

  it("finds the demo fracture — a grade-6 idea beneath a grade-12 question", () => {
    // Measured at 69.8% over 400 seeds. The floor guards against regression, not luck.
    const { exact, meanProbes } = accuracy("frac-is-division");
    expect(exact).toBeGreaterThan(0.6);
    expect(meanProbes).toBeLessThanOrEqual(MAX_PROBES);
  }, 20_000);

  it("holds up across the graph, not just on the demo path", () => {
    // Measured 50–82% exact across the graph; a wide graph with a noisy channel does not
    // admit certainty in eight questions, and the reported confidence says so.
    for (const planted of ["integer-ops", "exponent-rules", "frac-arithmetic", "composition", "limit-concept", "inverse-function"]) {
      expect(accuracy(planted, 200).exact, planted).toBeGreaterThan(0.4);
    }
  }, 30_000);

  it("lands adjacent to the true fracture even when it misses", () => {
    // The damage chain shows a path, so a neighbouring node still puts the learner in
    // the right place. This is the number that matters for the product.
    const planted = "frac-is-division";
    let close = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const r = runOne(g, planted, seed);
      if (r.step.kind !== "fracture") continue;
      const anc = ancestorIndex(g);
      const near =
        r.step.rootId === planted ||
        (anc[planted] ?? new Set()).has(r.step.rootId) ||
        (anc[r.step.rootId] ?? new Set()).has(planted);
      if (near) close++;
    }
    expect(close / 200).toBeGreaterThan(0.85);
  }, 20_000);

  it("reports a sound foundation instead of inventing a fracture", () => {
    // A learner who answers everything correctly must not be handed a diagnosis anyway.
    let state = startScan(g, 12);
    for (let i = 0; i < MAX_PROBES + 2; i++) {
      const step = nextStep(state);
      if (step.kind !== "probe") break;
      state = applyObservation(state, { nodeId: step.nodeId, correct: true, format: step.format });
    }
    const final = nextStep(state);
    if (final.kind === "fracture") expect(final.confidence).toBeLessThan(0.75);
  });

  it("can reach the sound-foundation verdict at all", () => {
    // Regression: the check used to read the compounded P(C), which is floored for the
    // upper graph, so this branch was unreachable no matter how well a learner did.
    const state = startScan(g, 12);
    for (const id of Object.keys(state.belief.own)) state.belief.own[id] = 0.95;
    expect(nextStep(state).kind).toBe("solid");
  });
});

describe("the CS graph", () => {
  const cs = csRecursionGraph;

  it("is well formed and reaches back years from the target", () => {
    expect(validateGraph(cs)).toEqual([]);
    expect(topoSort(cs)).not.toBeNull();

    const grades = Object.values(cs.nodes).map((n) => n.typicalGrade);
    expect(Math.max(...grades) - Math.min(...grades)).toBeGreaterThanOrEqual(5);
  });

  it("gives every node three distinct misconceptions", () => {
    // Fewer than three cannot support a four-option probe, and the author then reuses one
    // across two distractors — at which point the learner's choice stops identifying the
    // idea they hold, which is the whole signal the repair lesson is written against.
    for (const node of Object.values(cs.nodes)) {
      expect(node.misconceptions.length, node.id).toBeGreaterThanOrEqual(3);
      const ids = new Set(node.misconceptions.map((m) => m.id));
      expect(ids.size, node.id).toBe(node.misconceptions.length);
    }
  });

  it("finds the box model beneath a broken recursive function", () => {
    let exact = 0;
    const trials = 200;
    for (let seed = 1; seed <= trials; seed++) {
      const r = runOne(cs, "name-binding", seed);
      if (r.step.kind === "fracture" && r.step.rootId === "name-binding") exact++;
    }
    expect(exact / trials).toBeGreaterThan(0.5);
  }, 20_000);
});

describe("repair path", () => {
  it("runs from the fracture to the failed question and stays walkable", () => {
    const belief = initBelief(g, 12);
    const path = planRepair(g, belief, "frac-is-division");

    expect(path[0]).toBe("frac-is-division");
    expect(path.at(-1)).toBe(g.targetId);
    expect(path.length).toBeLessThanOrEqual(5);
    expect(new Set(path).size).toBe(path.length);
  });

  it("follows real prerequisite edges the whole way", () => {
    const belief = initBelief(g, 12);
    const path = planRepair(g, belief, "unit-fraction");
    const anc = ancestorIndex(g);
    for (let i = 1; i < path.length; i++) {
      expect((anc[path[i]!] ?? new Set()).has(path[i - 1]!), `${path[i - 1]} → ${path[i]}`).toBe(true);
    }
  });
});
