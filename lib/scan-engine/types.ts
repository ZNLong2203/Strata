/**
 * Core types for the diagnostic engine.
 *
 * Nothing in `lib/scan-engine/` may import from `lib/content/`. The engine is
 * deterministic and runs with no network access — that separation is what makes
 * "turn the model off and the diagnosis still runs" literally true.
 */

export type Misconception = {
  id: string;
  /** How a learner holding this misconception would put it, in their own words. */
  text: string;
};

export type SkillNode = {
  id: string;
  /** Short human label shown in the damage chain. */
  label: string;
  /** The precise claim being tested. Feeds probe authoring. */
  statement: string;
  /** Grade at which this is normally taught. Drives the depth gauge. */
  typicalGrade: number;
  misconceptions: Misconception[];
};

export type SkillGraph = {
  subject: string;
  /** The skill the learner failed — the top of the graph. */
  targetId: string;
  nodes: Record<string, SkillNode>;
  /** `prereqs[v]` = nodes that must be held before v. Edge direction is u → v. */
  prereqs: Record<string, string[]>;
};

/**
 * Two separate quantities per node, and keeping them apart is the whole point:
 *
 *   own[v]  P(L_v) — the learner holds the idea at v itself
 *   can[v]  P(C_v) — the learner can actually perform v
 *
 * They are related by a noisy-AND: P(C_v) = P(L_v) · ∏ P(C_u) over prerequisites u.
 * `can` is always derived; never assign to it outside `recomputeCan`.
 */
export type Belief = {
  own: Record<string, number>;
  can: Record<string, number>;
};

export type Observation = {
  nodeId: string;
  correct: boolean;
  /** Which wrong idea the learner picked — not merely that they were wrong. */
  chosenMisconceptionId?: string;
  latencyMs?: number;
};

export type BktParams = {
  /** P(G) — answered correctly without holding the skill. */
  guess: number;
  /** P(S) — answered incorrectly despite holding it. */
  slip: number;
  /**
   * P(T) — acquisition per opportunity.
   *
   * Pinned to 0 during diagnosis. A non-zero learning rate lets the model conclude
   * the learner is improving simply because they answered questions, which biases
   * the estimate upward exactly when it needs to be honest. We are measuring, not
   * teaching. Repair turns it on.
   */
  learn: number;
  /** λ — share of a wrong answer blamed on the foundation rather than the node. */
  blame: number;
};

export const DIAGNOSTIC_PARAMS: BktParams = {
  guess: 0.25,
  slip: 0.1,
  learn: 0,
  blame: 0.4,
};

export const REPAIR_PARAMS: BktParams = {
  ...DIAGNOSTIC_PARAMS,
  learn: 0.35,
};

export type ScanStatus = "scanning" | "found" | "solid";

export type ScanState = {
  graph: SkillGraph;
  belief: Belief;
  /** Node ids already probed, in order. */
  asked: string[];
  observations: Observation[];
  /** p(root fracture = v), normalised over the candidate set. */
  rootPosterior: Record<string, number>;
  entropyTrace: number[];
  status: ScanStatus;
  rootId?: string;
  rootConfidence?: number;
};

export const MAX_PROBES = 6;
export const CONFIDENCE_TO_STOP = 0.75;
/** Above this, a node counts as held — used to detect "no fracture". */
export const SOLID_THRESHOLD = 0.8;
