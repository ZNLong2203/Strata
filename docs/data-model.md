# Data model

Drizzle over Postgres. Content tables are shared by every learner; session tables are
per-learner; two small tables exist because of specific failures and are noted below.

```ts
/* ── Content: written once, read by everyone ─────────────────────────── */

subjects        id · label · seeded

skillNodes      id · subjectId · label · statement · typicalGrade
                fragility          1–5, authored — weights the prior
                misconceptions     {id, text}[]
                embedding          number[] — label + statement, for matching and dedupe

skillEdges      prereqId → nodeId          (u is a prerequisite of v)

probes          id · nodeId · format: "mcq" | "short"
                prompt · choices: {id, text, misconceptionId?}[] · answerId
                code               the snippet the question is about, when there is one
                acceptable         accepted answers for short-answer probes
                reviewed           hand-reviewed probes are preferred by the selector

lessons         (nodeId, misconceptionId) · reframe · simTemplate · simParams

/* ── Session: one learner, one scan ──────────────────────────────────── */

sessions        id · anonId · subjectId · targetNodeId
                seedQuestion       returned verbatim on Prove. The same question
                seedQuestionId     which curated question it came from, if any
                proveOptions       the four options Prove will show
                learnerGrade · status · rootNodeId · rootConfidence

observations    sessionId · nodeId · probeId · correct · order
                chosenMisconceptionId   which wrong idea, not merely "wrong"
                optionCount             how many options they chose between
                declined                they said they did not know
                latencyMs

beliefSnapshots (sessionId, step) · can · rootPosterior · entropy

repairSteps     sessionId · nodeId · order · reframe
                simTemplate · simParams · checkProbeId · passed

/* ── Operational ─────────────────────────────────────────────────────── */

modelCalls      (day, kind) · calls
```

Full definitions in [`lib/db/schema.ts`](../lib/db/schema.ts).

## Columns worth explaining

**`observations.chosenMisconceptionId`** is the most important column here. It turns *you
were wrong* into *you were wrong in this particular way*. Repair lessons are written against
it, so two learners who fail the same node receive different lessons.

**`observations.declined`** records that the learner said they did not know rather than
picking. It is *stronger* evidence than a wrong answer: a wrong multiple-choice answer is
consistent with a quarter-chance guess that missed, whereas nobody declines to guess about
an idea they hold. The belief update reads it at a guess rate of 0.01 rather than 0.25.

**`observations.optionCount`** exists because the guess rate is a property of the question
asked, not a constant. A three-option probe leaks a third, not a quarter, and the belief
update divides by that number.

**`skillNodes.fragility`** is how often a concept turns out to be the real gap underneath a
later failure, 1–5, authored deliberately. An earlier version inferred it from the number of
documented misconceptions, which measured how thoroughly each row had been written rather
than anything about learners — and it showed, by favouring the single node that had been
written out in full.

**`sessions.seedQuestionId` and `sessions.proveOptions`** exist because of the same mistake
made twice. Prove matched a session to its question by comparing the *text*, which broke the
moment the seeded questions were rewritten as LaTeX. And it only ever looked in the curated
list, so a scan started by typing a question or photographing homework could never reach
Prove at all — 100 of 108 sessions, and both of the entry points the product is built
around. Sessions carry their own key and their own options now.

**`lessons`** is keyed on (node, misconception) rather than on session, because a lesson is
written against a wrong idea, not against a person. Before it existed, 37 sessions had
authored 25 lessons covering 10 distinct concepts, and every future session would have kept
re-buying them.

**`modelCalls`** counts every model call by day and kind, because the aggregate is
misleading in a way that leads to the wrong decision: almost all of it is content authored
once and stored, while a scan on a seeded subject makes no model calls at all. `npm run
spend` prints the breakdown.

**`observations.latencyMs`** — a correct answer in under two seconds on hard material is a
guess. The guess rate for that single observation is raised rather than trusting it.

**`beliefSnapshots.entropy`** replays the drill animation and acts as a debugging trace. Note
what it is *not*: realised entropy may rise on a surprising answer, which is ordinary
Bayesian updating. What is guaranteed is that every probe was chosen to reduce it in
expectation.
