# Algorithms

Strata has four layers. **Only two of them call a language model.** The layers that make
every decision — what you know, what to ask next, where the gap is — are deterministic
TypeScript running on the server.

That split is deliberate and it is the reason the diagnosis is reproducible: the same
answers always produce the same fracture.

| Layer | Name | LLM? | Responsibility |
|---|---|---|---|
| 1 | Graph synthesis | yes | Build the prerequisite DAG for a target skill |
| 2 | Belief network | **no** | Estimate what the learner actually holds |
| 3 | Probe selection | **no** | Choose the next question |
| 4 | Probe & lesson authoring | yes | Write questions and repair lessons |

---

## Layer 1 — Prerequisite graph synthesis

A DAG `G = (V, E)` where an edge `u → v` means *"u is a prerequisite of v"*.

```ts
type SkillNode = {
  id: string;
  label: string;            // "A fraction is a division"
  statement: string;        // the precise claim being tested
  typicalGrade: number;     // 6 — drives the depth gauge label
  misconceptions: { id: string; text: string }[];
};
```

Claude (`claude-opus-5`) generates the graph through structured outputs. Generated graphs
hallucinate, so no graph is trusted before passing three guards:

**Cycle rejection.** A prerequisite relation cannot contain a cycle. Topological sort must
succeed or the graph is regenerated. Cheap, and it catches a surprising amount.

**Grade monotonicity.** For every edge `u → v`, `grade(u) ≤ grade(v)`. A prerequisite
cannot be taught after the thing it supports. Violating edges are dropped.

**Embedding dedupe.** Nodes with cosine similarity > 0.92 are merged. Models reliably emit
"basic fractions" and "fraction concepts" as two separate ideas.

Graphs are cached per `(subject, targetSlug)`. The three demo subjects ship as committed
JSON in `data/seed/`, so the demo path performs no graph synthesis at runtime.

---

## Layer 2 — Belief network

Each node carries two distinct quantities. Keeping them apart is what lets the model
express learning debt at all:

| | meaning |
|---|---|
| `P(Lᵥ)` | you hold the idea at `v` itself |
| `P(Cᵥ)` | you can actually *perform* `v` |

They are related by a **noisy-AND** — you can only do `v` if you hold `v` *and* you can do
everything it rests on:

```
P(Cᵥ) = P(Lᵥ) · ∏ P(C_u)        for every prerequisite u of v
```

That product is the thesis of the project written as an equation. One low value deep in
the graph multiplies through and degrades everything above it, even when every skill above
it is individually fine. That is what learning debt *is*.

### Observation model

Learners guess and slip, so a single answer is weak evidence. Answers update beliefs
through **Bayesian Knowledge Tracing** (Corbett & Anderson, 1995):

```
                    P(Cᵥ)·(1 − S)
P(Cᵥ | correct) = ─────────────────────────────
                  P(Cᵥ)·(1 − S) + (1 − P(Cᵥ))·G

                       P(Cᵥ)·S
P(Cᵥ | wrong)   = ─────────────────────────────
                  P(Cᵥ)·S + (1 − P(Cᵥ))·(1 − G)
```

| parameter | value | note |
|---|---|---|
| `G` guess | `0.25` MCQ · `0.05` short answer | why confirming probes are short answer |
| `S` slip | `0.10` | |
| `P(T)` learn | **`0` while diagnosing**, `0.35` while repairing | see below |
| `P(L₀)` prior | `clamp(0.55 + 0.05·(learnerGrade − typicalGrade), 0.35, 0.92)` | older material is likelier held |

**On `P(T) = 0` during diagnosis.** Standard BKT assumes a learner may acquire the skill
at each opportunity. During diagnosis that assumption is actively harmful: a non-zero
learning rate lets the model conclude the student is improving simply because they
answered questions, which biases the estimate upward exactly when we need it honest.
We are measuring, not teaching. `P(T)` turns on only in the repair phase.

### Propagation

After an observation at `v`, two passes run over the graph:

- **Down (evidence).** A wrong answer at `v` implicates `v` *or* anything beneath it. Direct
  prerequisites are discounted by `λ = 0.4`:
  `P(L_u) ← P(L_u) · (1 − λ·(1 − P(Cᵥ)))`, applied at most two levels deep — beyond that the
  signal is too diffuse, and we would rather probe than guess.
- **Up (recompute).** Recompute `P(C)` for all descendants in topological order via the
  noisy-AND.

With `|V| ≈ 60` both passes run in under a millisecond, so no approximate inference is needed.

---

## Layer 3 — Probe selection

### The target

> **Root fracture** — a node `r` where `P(L_r)` is low but every prerequisite of `r` is
> held. The deepest point at which understanding is still intact underneath.

We are looking for the frontier of not-knowing inside a partial order.

### Why binary search applies

Under **downward closure** — if you can do `v`, you can almost certainly do everything `v`
rests on — the ancestor set becomes monotone, and every monotone structure is
binary-searchable:

- answering **correctly** at `v` eliminates `Anc(v) ∪ {v}`
- answering **incorrectly** collapses the candidate set to `Anc(v) ∪ {v}`

This is `git bisect`, run on a DAG instead of a commit history, with noisy observations
instead of certain ones.

### Choosing the probe

With `p(r = v)` the posterior over where the root lies, each probe maximizes information gain:

```
m(v)   = Σ  p(r = u)      for u ∈ Anc(v) ∪ {v}       // posterior mass beneath v

IG(v)  = H(p) − [ m(v)·H(p | wrong) + (1 − m(v))·H(p | correct) ]

v*     = argmax IG(v)
```

`IG` peaks at `m(v) ≈ 0.5` — the node that halves the belief mass. In a chain that is the
midpoint; in a DAG it is a balanced separator. The implementation uses the equivalent and
cheaper `score(v) = min(m(v), 1 − m(v)) · probeQuality(v)`, where `probeQuality` penalizes
nodes with no reviewed probe or no clean way to isolate them.

| ancestors | sequential | Strata |
|---|---|---|
| 15 | 15 | ~4 |
| 47 | 47 | **5–6** |
| 120 | 120 | ~7 |

### Stopping

Any of: `max p(r=v) > 0.75` · six probes asked · one candidate left · every node above
`P(C) = 0.8` (no fracture — the learner's foundation is sound, which is a real and
reported outcome, not a failure).

### Oscillation

If the posterior flips between deep and shallow across probes, that is the signature of a
guess or a slip. The engine issues one confirming probe at the current leader in
**short-answer** form, dropping `G` from `0.25` to `0.05` and sharpening the signal.

---

## Layer 3b — Repair path

Given root `r` and target `T`, produce 3–5 rebuilding steps. Not the shortest path — the
shortest path skips exactly the nodes that are shaky. Instead, maximize accumulated
weakness over a DAG, by dynamic programming in topological order:

```
W(v) = 1 − P(C_v)

f(v) = W(v) + max f(u)     over successors u on some r → T path
```

Trace `f` from `r` to `T`, then compress to ≤ 5 nodes by keeping the highest-`W` nodes and
always retaining `r` and `T`. Runs in `O(V + E)`.

---

## Layer 4 — Probe & lesson authoring

**A probe must test exactly one node and nothing else.** A fractions question that also
requires algebra corrupts the signal and sends the bisect the wrong way. Every authoring
prompt therefore carries the node's `statement`, its known misconceptions, and an explicit
ban list of every descendant.

**Every distractor is a named misconception**, not filler. So which wrong answer you pick
does not merely say *wrong* — it says *wrong in this specific way*, and that misconception
id is what the repair lesson is written against. Two learners failing the same node get
different lessons.

**Repair simulations are hand-built React components.** The model picks a template and
fills its parameters; it does not generate code. Generated simulations take 30 seconds and
occasionally produce nonsense, and a diagnostic tool that embarrasses itself is worse than
one that is merely less flashy.

---

## Invariants under test

`lib/scan-engine/` is covered by unit tests asserting:

1. graphs containing a cycle are rejected
2. entropy decreases monotonically across probes
3. a simulated learner with a known gap at node `X` is diagnosed at `X` within six probes
   in ≥ 90% of randomized runs
4. `P(T) = 0` holds for every diagnostic update

---

## Reference

Corbett, A. T., & Anderson, J. R. (1995). *Knowledge tracing: Modeling the acquisition of
procedural knowledge.* User Modeling and User-Adapted Interaction, 4(4), 253–278.
