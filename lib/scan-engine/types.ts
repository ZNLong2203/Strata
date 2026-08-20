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
  /**
   * How often this concept turns out to be the real gap underneath a later failure,
   * 1–5. Weights the prior before any question is asked.
   *
   * Authored deliberately rather than inferred. An earlier version read it off the
   * number of documented misconceptions, which measured how thoroughly a row had been
   * written rather than anything about learners — and it showed, by favouring exactly
   * the one node that had been written out in full.
   */
  fragility?: number;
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
 * They are related by weakest link: P(C_v) = min(P(L_v), min P(C_u)) over prerequisites u.
 * `can` is always derived; never assign to it outside `recomputeCan`.
 */
export type Belief = {
  own: Record<string, number>;
  can: Record<string, number>;
};

/**
 * Multiple choice is fast and low-friction but leaks a 25% guess rate, which costs real
 * information per probe. Short answer costs the learner a few more seconds and drops it
 * to 5%. The engine spends that friction only where it buys the most: on the probes that
 * separate the final candidates.
 */
export type ProbeFormat = "mcq" | "short";

/** Fallback when a probe does not report its own option count. */
export const GUESS_RATE: Record<ProbeFormat, number> = { mcq: 0.25, short: 0.05 };

/**
 * The guess rate of an actual probe, which is 1/n for n options — not a constant.
 *
 * The belief update divides by this number, so an assumed 0.25 on a three-option probe
 * quietly overstates how much a correct answer proves.
 */
export function guessRateFor(
  format: ProbeFormat,
  optionCount?: number,
  declined?: boolean,
): number {
  // Nobody accidentally guesses right while saying they cannot guess.
  if (declined) return 0.01;
  if (format === "short") return GUESS_RATE.short;
  if (optionCount === undefined || optionCount < 2) return GUESS_RATE.mcq;
  return 1 / optionCount;
}

export type Observation = {
  nodeId: string;
  correct: boolean;
  format?: ProbeFormat;
  /** How many options the learner actually chose between. Sets the guess rate. */
  optionCount?: number;
  /**
   * The learner said they did not know, rather than picking something.
   *
   * Stronger evidence than a wrong answer, and cleaner. A wrong multiple-choice answer is
   * consistent with a quarter-chance guess that missed; declining to guess at all almost
   * never happens when the idea is actually held.
   */
  declined?: boolean;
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
  /**
   * κ — how strongly a correct answer vouches for the foundation beneath it.
   *
   * Deliberately larger than `blame`, because the two directions are not symmetric.
   * Success at v is close to a logical implication: under downward closure you cannot
   * perform v without everything v rests on. Failure at v is ambiguous — it could be v
   * itself or anything beneath it, so the blame must be spread thin. Confirmation is
   * strong evidence; failure is a direction to search.
   */
  lift: number;
};

export const DIAGNOSTIC_PARAMS: BktParams = {
  guess: 0.25,
  slip: 0.1,
  learn: 0,
  blame: 0.25,
  lift: 0.7,
};

/** How far evidence travels down the graph, and how fast it weakens per hop. */
export const PROPAGATION_DEPTH = 8;
/** Confirmation travels far — it is nearly a logical implication. */
export const PROPAGATION_DECAY = 0.75;
/** Doubt travels barely at all — a failure says where to look, not what is broken. */
export const BLAME_DECAY = 0.35;

export const REPAIR_PARAMS: BktParams = {
  ...DIAGNOSTIC_PARAMS,
  learn: 0.35,
};

/**
 * The hypothesis that there is no fracture at all — the failed question was a slip, and
 * the foundation is sound.
 *
 * It lives in the posterior alongside every node rather than being a threshold applied
 * afterwards. A normalised distribution over node hypotheses alone always sums to one,
 * so it will hand back a confident root even for a learner who answers everything
 * correctly; the mass has nowhere else to go. Giving "nothing is broken" its own
 * hypothesis lets the same Bayes update settle the question.
 */
export const NO_FRACTURE = "__none__";
/**
 * Prior mass on "no fracture", as a fraction of the total node mass — before knowing
 * anything at all, including that the learner just failed the target.
 *
 * Deliberately generous. The opening failure is then folded in through the same
 * likelihood as every other observation, which knocks it down by roughly the ratio
 * (1 − guess) : slip. An earlier version hand-set this to a small number instead and got
 * the arithmetic subtly wrong in the other direction: the hypothesis stayed strong enough
 * that clearing the lower graph pushed a single aggregated "nothing is broken" past ten
 * individually-thin upper-graph nodes, and scans ended after three questions.
 */
export const NO_FRACTURE_PRIOR = 0.5;
/** How much posterior "nothing is broken" must earn before the scan reports it. */
export const SOLID_POSTERIOR = 0.5;
/** …and it may not be reported before this many questions, however the mass falls. */
export const MIN_PROBES_BEFORE_SOLID = 4;

export type ScanStatus = "scanning" | "found" | "solid";

export type ScanState = {
  graph: SkillGraph;
  belief: Belief;
  /** Beliefs as they stood before any probe — the yardstick for foundation decay. */
  baseline: Belief;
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

/**
 * The probe budget, set by measurement rather than by taste.
 *
 * A 40-candidate graph carries ~5.3 bits of uncertainty. A multiple-choice probe with a
 * 25% guess rate returns roughly 0.35 bits; short answer at 5% returns roughly 0.6. Six
 * multiple-choice probes therefore cannot pin one node in forty, and pretending otherwise
 * just produces a confident wrong answer. Eight probes, escalating to short answer once
 * the field narrows, is what the numbers actually support — about two and a half minutes
 * of the learner's time.
 */
export const MAX_PROBES = 8;
/** Above this posterior, the remaining question is *which of two*, so sharpen the channel. */
export const SHARPEN_THRESHOLD = 0.3;
/** Probes left at which the engine stops exploring the field and starts separating leaders. */
export const ENDGAME_PROBES = 4;
export const ENDGAME_THRESHOLD = 0.15;
/** How many hypotheses stay in contention during the endgame. */
export const ENDGAME_HYPOTHESES = 4;
export const CONFIDENCE_TO_STOP = 0.75;
/** Above this, a node counts as held — used to detect "no fracture". */
export const SOLID_THRESHOLD = 0.8;
