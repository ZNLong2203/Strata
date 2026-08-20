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
import { entropy, isOscillating, rootPrior, rootScore, selectProbe, shouldStop, updateRootPosterior } from "./select";
import { ancestorIndex } from "./graph";
import type { BktParams, Observation, ProbeFormat, ScanState, SkillGraph } from "./types";
import { DIAGNOSTIC_PARAMS, guessRateFor, SHARPEN_THRESHOLD } from "./types";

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

  // The prior is read off the belief state exactly once. From here the posterior is
  // carried forward by Bayes on each observation and never recomputed from beliefs.
  //
  // The opening failure is one of those observations, not a special case: every node
  // hypothesis sits at or beneath the target and so predicts it, while "nothing is
  // broken" has to explain it as a slip. Running it through the same likelihood is what
  // makes the no-fracture prior an honest starting belief rather than a tuned constant.
  const posterior = updateRootPosterior(
    rootPrior(graph, belief),
    ancestorIndex(graph),
    graph.targetId,
    false,
    { ...DIAGNOSTIC_PARAMS, guess: 0.05 },
  );
  return {
    graph,
    belief,
    baseline: { own: { ...belief.own }, can: { ...belief.can } },
    asked: [],
    observations: [{ nodeId: graph.targetId, correct: false }],
    rootPosterior: posterior,
    entropyTrace: [entropy(posterior)],
    status: "scanning",
  };
}

export type NextStep =
  | { kind: "probe"; nodeId: string; format: ProbeFormat; confirming: boolean }
  | { kind: "fracture"; rootId: string; confidence: number; path: string[]; years: number }
  | { kind: "solid" };

export function nextStep(
  state: ScanState,
  probeQuality?: (nodeId: string) => number,
): NextStep {
  const decision = shouldStop(state.graph, state.belief, state.rootPosterior, state.asked, state.baseline);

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

  const candidate = selectProbe(state.graph, state.rootPosterior, state.asked, probeQuality, state.belief, state.baseline);
  if (candidate === null) {
    const leader = Object.entries(rootScore(state.graph, state.belief, state.rootPosterior, state.baseline)).sort((a, b) => b[1] - a[1])[0];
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

  // Two reasons to spend the extra friction of a short-answer probe: the field has
  // narrowed to a decision between neighbours, or the posterior is oscillating — the
  // signature of a guess or a slip rather than a real signal. Either way the answer is
  // a cleaner channel, not another multiple-choice question.
  const leader = Math.max(0, ...Object.values(rootScore(state.graph, state.belief, state.rootPosterior, state.baseline)));
  const confirming = isOscillating(state.entropyTrace);
  // The guess rate is the binding constraint on how much a probe can tell us, so the
  // engine only spends multiple-choice on the opening probes, where the field is wide
  // enough that a cheap bit is still a useful bit.
  const format: ProbeFormat =
    confirming || state.asked.length >= 2 || leader > SHARPEN_THRESHOLD ? "short" : "mcq";

  return { kind: "probe", nodeId: candidate.nodeId, format, confirming };
}

export function applyObservation(
  state: ScanState,
  observation: Observation,
  base: BktParams = DIAGNOSTIC_PARAMS,
): ScanState {
  // The guess rate is a property of how the question was asked, not a global constant.
  const params: BktParams = {
    ...base,
    guess: guessRateFor(observation.format ?? "mcq", observation.optionCount, observation.declined),
    // Declining is also not a slip — someone who holds the idea does not say they cannot
    // guess — so the observation is treated as near-certain in both directions.
    slip: observation.declined ? 0.02 : base.slip,
  };

  const belief = {
    own: { ...state.belief.own },
    can: { ...state.belief.can },
  };

  observe(state.graph, belief, observation.nodeId, observation.correct, params, observation.latencyMs);

  const posterior = updateRootPosterior(
    state.rootPosterior,
    ancestorIndex(state.graph),
    observation.nodeId,
    observation.correct,
    params,
  );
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
