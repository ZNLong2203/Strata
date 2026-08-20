# Data model

Drizzle over Postgres. Content tables are shared across all learners; session tables are
per-learner.

```ts
/* ── Content ─────────────────────────────────────────────── */

skillNodes    id · subjectId · label · statement · typicalGrade
              misconceptions: {id, text}[] · embedding: number[]

skillEdges    prereqId → nodeId          (u is a prerequisite of v)

probes        id · nodeId · kind: "mcq" | "short"
              prompt · choices: {id, text, misconceptionId?}[] · answerId
              pGuess: 0.25 mcq / 0.05 short
              reviewed: boolean          ← hand-reviewed probes are preferred

/* ── Session ─────────────────────────────────────────────── */

sessions      id · anonId · subjectId · targetNodeId
              seedQuestion               ← returned verbatim on the Prove screen
              learnerGrade · status · rootNodeId · rootConfidence

observations  sessionId · nodeId · probeId · correct
              chosenMisconceptionId      ← which wrong idea, not just "wrong"
              latencyMs · order

beliefSnapshots  sessionId · step · can: Record<nodeId, number>
                 rootPosterior · entropy

repairSteps   sessionId · nodeId · order
              reframe · simTemplate · simParams · checkProbeId · passed
```

Full definitions in [`lib/db/schema.ts`](../lib/db/schema.ts).

## Three columns worth explaining

**`observations.chosenMisconceptionId`** is the most important column in the schema. It
turns *you were wrong* into *you were wrong in this particular way*. Repair lessons are
written against it, so two learners who fail the same node receive different lessons.

**`beliefSnapshots.entropy`** serves two purposes: replaying the drill animation, and
acting as a test invariant. Entropy must decrease monotonically across probes; if it rises,
probe selection has a bug.

**`observations.latencyMs`** — a correct answer in under two seconds on a hard node is a
guess. The guess rate for that single observation is raised accordingly rather than trusting
it at face value.
