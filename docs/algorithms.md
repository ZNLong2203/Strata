# Algorithms

Strata has four layers. **Only two of them call a language model.** The layers that make
every decision — what you know, what to ask next, where the gap is — are deterministic
TypeScript running on the server.

That split is deliberate and it is the reason the diagnosis is reproducible: the same
answers always produce the same fracture.

| Layer | Name | LLM? | Responsibility |
|---|---|---|---|
| 1 | Graph synthesis | yes | Build the prerequisite DAG for a target skill |
| 2 | Belief network | **no** | Estimate what the learner actually holds (weakest-link + BKT) |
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

Gemini 3.1 Pro generates the graph through structured outputs. Generated graphs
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

They are related by **weakest link** — you can perform `v` only as well as the shakiest
thing it stands on:

```
P(Cᵥ) = min( P(Lᵥ), min P(C_u) )      over every prerequisite u of v
```

One broken idea deep in the graph caps everything above it, however solid each of those
skills is on its own. That cap is what learning debt is.

> **This started as a product, `P(Lᵥ) · ∏ P(C_u)`, and the product was wrong.** It reads
> beautifully and it decays geometrically with chain depth: a grade-11 skill resting on an
> eight-level chain hit the clamp floor *before any evidence arrived*, for every learner.
> Three things downstream were silently reading a saturated constant — foundation
> comparison, damage-chain severity, and repair-path weighting — and the "your foundation
> is sound" verdict had become unreachable by construction. A product also claims that
> twenty adequate prerequisites are worse than one broken one, which is not how
> prerequisite structure behaves.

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
| `G` guess | `1/n` for an n-option probe · `0.05` short answer · `0.01` declined | see below |
| `S` slip | `0.10` | |
| `P(T)` learn | **`0` while diagnosing**, `0.35` while repairing | see below |
| `κ` lift | `0.7` | confirmation travels far — see asymmetry below |
| `λ` blame | `0.25`, decaying `0.35` per hop | doubt travels barely at all |
| `P(L₀)` prior | `clamp(0.55 + 0.05·(learnerGrade − typicalGrade), 0.35, 0.92)` | older material is likelier held |

**The guess rate is measured, not assumed.** It is a property of the question actually
asked: a three-option probe leaks a third, not a quarter, and the belief update divides by
that number. Nodes with only two documented misconceptions can only support three honest
options, so assuming 0.25 there quietly overstates how much a correct answer proves.

**"I don't know" is its own observation.** A learner who says so rather than picking is read
at a guess rate of 0.01 and a slip rate of 0.02 — near-certain in both directions. It is
stronger evidence than a wrong answer, because a wrong multiple-choice answer is consistent
with a quarter-chance guess that missed, whereas nobody declines to guess about an idea they
hold. Measured on a live scan, declining moves P(hold) to 0.26 where a wrong pick moves it
to 0.48. Without the option, the only honest move on a screen that hides right-or-wrong is
to guess, which puts noise into the one place the diagnosis cannot afford it.

**On `P(T) = 0` during diagnosis.** Standard BKT assumes a learner may acquire the skill
at each opportunity. During diagnosis that assumption is actively harmful: a non-zero
learning rate lets the model conclude the student is improving simply because they
answered questions, which biases the estimate upward exactly when we need it honest.
We are measuring, not teaching. `P(T)` turns on only in the repair phase.

### Propagation

After an observation at `v`, two passes run over the graph:

- **Down (evidence).** Confirmation and doubt are deliberately asymmetric. A correct answer
  is close to a logical implication under downward closure — you cannot perform `v` without
  everything `v` rests on — so it lifts the whole region beneath it, reaching every ancestor
  and weakening slowly (`κ = 0.7`, decay `0.75` per hop). A wrong answer is only a
  *direction to search*: it could be `v` or anything beneath it, so its blame is faint and
  dies within a couple of hops (`λ = 0.25`, decay `0.35`).
- **Up (recompute).** Recompute `P(C)` for all descendants in topological order.

Belief updates move only in the direction the evidence points — a wrong answer may lower a
node's skill estimate and never raise it. Without that guard, dividing the posterior by a
small support let `posterior / support` exceed 1, so a *wrong* answer pinned the node at the
ceiling; it cost most of the upper graph's accuracy before it was found.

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

### Measured, not asserted

Against simulated learners with a planted gap, answering with the full guess-and-slip
noise, 400 randomised runs each:

| planted gap | fragility | exact | exact or adjacent | mean probes |
|---|---|---|---|---|
| `function-notation` (grade 9) | 5 | 82.3% | 95.0% | 6.0 |
| `simplify-rational` (grade 9) | 5 | 77.8% | 89.8% | 6.0 |
| `inverse-function` (grade 10) | 3 | 77.8% | 88.3% | 6.5 |
| `composition` (grade 10) | 3 | 77.5% | 84.3% | 6.5 |
| `exponent-rules` (grade 8) | 3 | 71.8% | 90.3% | 6.4 |
| `frac-is-division` (grade 6, the demo) | 5 | **69.8%** | **94.0%** | 6.2 |
| `integer-ops` (grade 6) | 2 | 50.5% | 85.5% | 7.0 |
| **mean over 14 planted gaps** | | **65.1%** | **84.7%** | 6.5 |

And on the CS graph (20 candidates beneath `recursion`, so a smaller search):

| planted gap | fragility | exact | exact or adjacent |
|---|---|---|---|
| `call-stack` (grade 11) | 5 | 84.7% | 96.7% |
| `parameters-are-locals` (grade 10) | 5 | 83.0% | 93.0% |
| `frames-are-independent` (grade 11) | 5 | 81.7% | 90.7% |
| `name-binding` (grade 7, the demo) | 5 | 62.7% | 87.7% |
| **mean over 10 planted gaps** | | **71.0%** | **90.0%** |

Two honest notes. Eight noisy probes cannot be certain about one node in forty — that is an
information bound, not an implementation gap, which is why the tool reports its confidence
instead of asserting a single answer. And the second column is the one that matters for a
learner: the fracture screen shows a chain, so landing on the neighbouring link still puts
them in the right place and the repair path still runs through the real gap.

### The probe budget

`MAX_PROBES = 8`, set by measurement rather than taste. A 40-candidate graph carries ~5.3
bits of uncertainty; a multiple-choice probe at a 25% guess rate returns roughly 0.35 bits
and short answer at 5% roughly 0.6. Six multiple-choice probes therefore cannot pin one node
in forty, and pretending otherwise just produces a confident wrong answer. The engine spends
multiple choice only on the opening probes, where a cheap bit is still useful, and escalates
to short answer once the field narrows — about two and a half minutes of the learner's time.

### Stopping

Any of: `max p(r=v) > 0.75` · six probes asked · one candidate left · every node above
`P(C) = 0.8` (no fracture — the learner's foundation is sound, which is a real and
reported outcome, not a failure).

### Oscillation

If posterior entropy rises across two consecutive probes, that is the signature of a guess
or a slip — an answer that contradicted the evidence and flattened the distribution instead
of sharpening it. The engine responds with a **short-answer** probe, dropping `G` from
`0.25` to `0.05`.

Note what this is *not*. Realised entropy is allowed to rise on any single surprising
observation; that is ordinary Bayesian updating, not a bug. What is guaranteed — and what
the test suite asserts — is that every probe is selected to reduce entropy *in expectation*,
which is exactly the information gain it maximises.

### Endgame

Information gain is the right objective while the field is wide. It stops being the right
objective once the answer is down to three or four candidates: the decision is now an argmax
over neighbours, and the question that best informs forty hypotheses is often useless for
separating two. With the budget nearly spent the engine restricts the distribution to the
live hypotheses, renormalises, and maximises information gain over *those* — falling back to
directly confirming the leader's prerequisites, which is the second clause of the root
fracture definition. This one change took the sparse upper graph from ~0% to 50–80%.

### Two evidence sources, one answer

The search posterior has a blind spot: two nodes that fall on the same side of every probe
keep their prior ratio forever, because every likelihood update multiplies them identically.
A node can be cornered without ever being distinguished from its neighbour. The belief state
has the complementary strength — direct measurement at each node — and the complementary
weakness of not knowing where the search has been. The reported root multiplies both:

```
score(v) = p(root = v) · (1 − P(L_v)) · relativeFoundation(v)
```

`relativeFoundation` compares the ground under `v` against what it was at the opening, not
against 1. Raw foundation strength is not comparable across depths, and comparing it
directly ruled out the entire upper graph before a single question was asked.

### The hypothesis that nothing is broken

`NO_FRACTURE` sits in the posterior alongside every node, with a prior near the slip rate
and a likelihood of `1 − P(S)` on every correct answer. A distribution over node hypotheses
alone always sums to one, so it hands back a confident root even for a learner who answers
everything correctly — the mass has nowhere else to go. Giving "your foundation is sound"
its own hypothesis lets the same Bayes update decide it, and it has to earn its verdict:
early on it outweighs every individual node simply because node mass is spread across forty
of them, so it only wins once correct answers have actually paid for it.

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

1. graphs containing a cycle are rejected, and grade-inverted edges are pruned
2. every selected probe has strictly positive expected information gain
3. belief moves only in the direction the evidence points
4. `P(T) = 0` holds for every diagnostic update
5. a simulated learner with a planted gap is diagnosed exactly >70% of the time on the demo
   path and >35% across the graph, adjacent >85%, never exceeding the probe budget
6. a learner who answers everything correctly is told their foundation is sound, rather than
   handed a fracture anyway

---

## Reference

Corbett, A. T., & Anderson, J. R. (1995). *Knowledge tracing: Modeling the acquisition of
procedural knowledge.* User Modeling and User-Adapted Interaction, 4(4), 253–278.
