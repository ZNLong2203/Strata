/**
 * The diagnostic engine.
 *
 * Deterministic, dependency-free, and testable with no database and no API key.
 * Nothing here calls a language model — that is enforced by the `no-model-imports`
 * lint rule and asserted in the test suite.
 */

export * from "./types";
export * from "./graph";
export * from "./belief";
export * from "./select";
export * from "./repair";

import { initBelief, observe } from "./belief";
import { damageChain, planRepair, yearsBuried } from "./repair";
import { entropy, isOscillating, rootPosterior, selectProbe, shouldStop } from "./select";
import type { BktParams, Observation, ScanState, SkillGraph } from "./types";
import { DIAGNOSTIC_PARAMS } from "./types";

/**
 * A scan opens with evidence already in hand: the learner failed the target. That is
 * folded in as a real observation rather than treated as a neutral starting point —
 * it is the strongest single piece of information we will ever get about them.
 *
 * It is scored as a short-answer failure (guess 0.05), because they attempted an open
 * problem rather than picking from four options.
 */
export function startScan(graph: SkillGraph, learnerGrade: number): ScanState {
  const belief = initBelief(graph, learnerGrade);

  observe(graph, belief, graph.targetId, false, { ...DIAGNOSTIC_PARAMS, guess: 0.05 });

  const posterior = rootPosterior(graph, belief);
  return {
    graph,
    belief,
    asked: [],
    observations: [{ nodeId: graph.targetId, correct: false }],
    rootPosterior: posterior,
    entropyTrace: [entropy(posterior)],
    status: "scanning",
  };
}

export type NextStep =
  | { kind: "probe"; nodeId: string; confirming: boolean }
  | { kind: "fracture"; rootId: string; confidence: number; path: string[]; years: number }
  | { kind: "solid" };

export function nextStep(
  state: ScanState,
  probeQuality?: (nodeId: string) => number,
): NextStep {
  const decision = shouldStop(state.graph, state.belief, state.asked);

  if (decision.stop && decision.reason === "solid") return { kind: "solid" };

  if (decision.stop) {
    const path = planRepair(state.graph, state.belief, decision.rootId);
    return {
      kind: "fracture",
      rootId: decision.rootId,
      confidence: decision.confidence,
      path,
      years: yearsBuried(state.graph, decision.rootId),
    };
  }

  const candidate = selectProbe(state.graph, state.belief, state.asked, probeQuality);
  if (candidate === null) {
    const leader = Object.entries(state.rootPosterior).sort((a, b) => b[1] - a[1])[0];
    if (leader === undefined) return { kind: "solid" };
    const [rootId, confidence] = leader;
    return {
      kind: "fracture",
      rootId,
      confidence,
      path: planRepair(state.graph, state.belief, rootId),
      years: yearsBuried(state.graph, rootId),
    };
  }

  // An oscillating posterior means a guess or a slip, not a real signal. Re-ask the
  // current leader in short-answer form, where the guess rate collapses to 0.05.
  return {
    kind: "probe",
    nodeId: candidate.nodeId,
    confirming: isOscillating(state.entropyTrace),
  };
}

export function applyObservation(
  state: ScanState,
  observation: Observation,
  params: BktParams = DIAGNOSTIC_PARAMS,
): ScanState {
  const belief = {
    own: { ...state.belief.own },
    can: { ...state.belief.can },
  };

  observe(state.graph, belief, observation.nodeId, observation.correct, params, observation.latencyMs);

  const posterior = rootPosterior(state.graph, belief);
  const next: ScanState = {
    ...state,
    belief,
    asked: [...state.asked, observation.nodeId],
    observations: [...state.observations, observation],
    rootPosterior: posterior,
    entropyTrace: [...state.entropyTrace, entropy(posterior)],
  };

  const step = nextStep(next);
  if (step.kind === "fracture") {
    next.status = "found";
    next.rootId = step.rootId;
    next.rootConfidence = step.confidence;
  } else if (step.kind === "solid") {
    next.status = "solid";
  }

  return next;
}

export { damageChain };
