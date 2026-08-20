import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import type { Misconception, ProbeFormat, ScanStatus } from "@/lib/scan-engine/types";

/* ── Content: shared by every learner ─────────────────────────────────── */

export const subjects = pgTable("subjects", {
  id: text("id").primaryKey(), // "math" | "cs" | "chem"
  label: text("label").notNull(),
  /** True once a hand-reviewed graph and probe set exist — the demo path requires it. */
  seeded: boolean("seeded").notNull().default(false),
});

export const skillNodes = pgTable(
  "skill_nodes",
  {
    id: text("id").primaryKey(), // "frac-is-division"
    subjectId: text("subject_id").notNull(),
    label: text("label").notNull(),
    statement: text("statement").notNull(),
    typicalGrade: integer("typical_grade").notNull(),
    /** Authored 1–5. Weights the prior before any question is asked. */
    fragility: integer("fragility").notNull().default(3),
    misconceptions: jsonb("misconceptions").$type<Misconception[]>().notNull(),
    /** Used only to merge near-duplicate nodes out of generated graphs. */
    embedding: jsonb("embedding").$type<number[]>(),
  },
  (t) => [index("skill_nodes_subject_idx").on(t.subjectId)],
);

/** u → v: u must be held before v. Direction matters; the DAG is not symmetric. */
export const skillEdges = pgTable(
  "skill_edges",
  {
    prereqId: text("prereq_id").notNull(),
    nodeId: text("node_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.prereqId, t.nodeId] }),
    index("skill_edges_node_idx").on(t.nodeId),
  ],
);

export const probes = pgTable(
  "probes",
  {
    id: text("id").primaryKey(),
    nodeId: text("node_id").notNull(),
    format: text("format").$type<ProbeFormat>().notNull(),
    prompt: text("prompt").notNull(),
    /** The snippet the question is about, when there is one. Rendered above the options. */
    code: text("code"),
    /** Each distractor names the misconception it embodies — never random noise. */
    choices: jsonb("choices")
      .$type<{ id: string; text: string; misconceptionId?: string }[]>(),
    answerId: text("answer_id"),
    /** Accepted answers for short-answer probes, normalised lower-case. */
    acceptable: jsonb("acceptable").$type<string[]>(),
    /** Hand-reviewed probes are preferred by the selector; the demo path uses only these. */
    reviewed: boolean("reviewed").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("probes_node_idx").on(t.nodeId)],
);

/**
 * Repair lessons, shared across everyone.
 *
 * A lesson is written against a concept and a specific wrong idea about it — not against a
 * person — so two students who fail "a fraction is a division" the same way should get the
 * same lesson rather than each paying to have it written again. Before this they did: 37
 * sessions had authored 25 lessons covering only 10 distinct concepts.
 */
export const lessons = pgTable(
  "lessons",
  {
    nodeId: text("node_id").notNull(),
    /** The wrong idea this is aimed at. Empty string when the probe captured none. */
    misconceptionId: text("misconception_id").notNull().default(""),
    reframe: text("reframe").notNull(),
    simTemplate: text("sim_template"),
    simParams: jsonb("sim_params").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.nodeId, t.misconceptionId] })],
);

/**
 * One row per day per kind of model call, so spend is visible rather than guessed at.
 *
 * Content authoring is a one-off cost that looks alarming in aggregate and is nearly zero
 * per user: a scan on a seeded subject makes no model calls at all. Without a count that
 * distinction is invisible, and the natural reaction to a large total is to stop using the
 * thing rather than to find out where it went.
 */
export const modelCalls = pgTable(
  "model_calls",
  {
    day: text("day").notNull(),
    kind: text("kind").notNull(),
    calls: integer("calls").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.kind] })],
);

/* ── Session: one learner, one scan ───────────────────────────────────── */

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    anonId: text("anon_id").notNull(), // strata_sid cookie — no accounts
    subjectId: text("subject_id").notNull(),
    targetNodeId: text("target_node_id").notNull(),
    /** Returned verbatim on the Prove screen. The same question, not a similar one. */
    seedQuestion: text("seed_question").notNull(),
    /**
     * Which curated question this came from, when it came from one.
     *
     * A stable key, not the text. Matching a session to its question by string equality
     * broke the moment the seeded questions were rewritten as LaTeX — every older scan
     * stopped being able to reach its own Prove screen.
     */
    seedQuestionId: text("seed_question_id"),
    /**
     * The multiple choice shown on Prove.
     *
     * Hand-written for curated questions; generated once for anything typed or
     * photographed, then stored here. Without it, Prove was unreachable for every scan that
     * did not start from one of five buttons — which is to say almost all of them.
     */
    proveOptions: jsonb("prove_options").$type<{ id: string; text: string; correct?: boolean }[]>(),
    learnerGrade: integer("learner_grade").notNull().default(12),
    status: text("status").$type<ScanStatus | "repairing" | "proved">().notNull(),
    rootNodeId: text("root_node_id"),
    rootConfidence: real("root_confidence"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("sessions_anon_idx").on(t.anonId)],
);

export const observations = pgTable(
  "observations",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").notNull(),
    nodeId: text("node_id").notNull(),
    probeId: text("probe_id").notNull(),
    correct: boolean("correct").notNull(),
    /** How many options the learner chose between. The guess rate is 1/n, not a constant. */
    optionCount: integer("option_count"),
    /**
     * The most important column here. It turns "you were wrong" into "you were wrong in
     * this particular way", and the repair lesson is written against it — so two learners
     * failing the same node get different lessons.
     */
    chosenMisconceptionId: text("chosen_misconception_id"),
    /** They said they did not know instead of picking. Cleaner evidence than a wrong pick. */
    declined: boolean("declined").notNull().default(false),
    /** A correct answer under two seconds on hard material is a guess, and is discounted. */
    latencyMs: integer("latency_ms"),
    order: integer("order").notNull(),
  },
  (t) => [index("observations_session_idx").on(t.sessionId)],
);

/** One row per probe: replays the drill animation, and doubles as a debugging trace. */
export const beliefSnapshots = pgTable(
  "belief_snapshots",
  {
    sessionId: text("session_id").notNull(),
    step: integer("step").notNull(),
    can: jsonb("can").$type<Record<string, number>>().notNull(),
    rootPosterior: jsonb("root_posterior").$type<Record<string, number>>().notNull(),
    entropy: real("entropy").notNull(),
  },
  (t) => [primaryKey({ columns: [t.sessionId, t.step] })],
);

export const repairSteps = pgTable(
  "repair_steps",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").notNull(),
    nodeId: text("node_id").notNull(),
    order: integer("order").notNull(),
    reframe: text("reframe").notNull(),
    /** Key into the hand-built simulation registry. The model picks; it does not generate. */
    simTemplate: text("sim_template"),
    simParams: jsonb("sim_params").$type<Record<string, unknown>>(),
    checkProbeId: text("check_probe_id"),
    passed: boolean("passed").notNull().default(false),
  },
  (t) => [index("repair_steps_session_idx").on(t.sessionId)],
);

/* ── Relations ────────────────────────────────────────────────────────── */

export const skillNodeRelations = relations(skillNodes, ({ many, one }) => ({
  probes: many(probes),
  subject: one(subjects, { fields: [skillNodes.subjectId], references: [subjects.id] }),
}));

export const probeRelations = relations(probes, ({ one }) => ({
  node: one(skillNodes, { fields: [probes.nodeId], references: [skillNodes.id] }),
}));

export const sessionRelations = relations(sessions, ({ many }) => ({
  observations: many(observations),
  repairSteps: many(repairSteps),
}));
