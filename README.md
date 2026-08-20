<div align="center">

# Strata

### Every wrong answer has a birthday.

**Strata is a learning diagnostic. When you get a question wrong it doesn't explain that
question — it drills backwards through the prerequisite graph beneath it to find the
concept that actually broke, usually years earlier, and rebuilds from there.**

</div>

---

## The problem

You failed a calculus question. Your tutor re-teaches calculus. You fail it again.

The problem was never calculus. It was a sentence you got quietly wrong in grade six —
that a fraction is "three small pieces" rather than "3 divided by 4" — and everything
built on top of it has been unstable ever since.

Education calls this **learning debt**, and it is well documented. What is strange is that
every study tool answers the question in front of you. They teach *forward*. The break is
behind you.

## What Strata does

```
1  SEED      Paste a question you just got wrong
2  DRILL     ~5 questions, 20 seconds each. A depth gauge falls: 11 · 10 · 9 · 8 · 7 · 6
3  FRACTURE  "A fraction IS a division" — grade 6, 87% confidence
             …and the damage chain: everything unstable since, ending at today
4  REPAIR    3–5 steps, bottom-up. Reframe, an interactive sim you drag, a check.
5  PROVE     The exact question you failed at the start. Same question, different person.
```

You never see the graph. You see one question and a number going down.

## How it works

Four layers. **Only two of them call a language model.**

| Layer | | Does |
|---|---|---|
| 1 · Graph synthesis | LLM | Builds the prerequisite DAG. Guarded by cycle rejection, grade monotonicity, and embedding dedupe |
| 2 · Belief network | **no LLM** | Noisy-AND over the graph, updated by Bayesian Knowledge Tracing |
| 3 · Probe selection | **no LLM** | Entropy-greedy binary search over a partial order |
| 4 · Authoring | LLM | Writes isolating questions and repair lessons |

The core idea, as one equation — you can only perform `v` if you hold `v` *and* can do
everything it rests on:

```
P(Cᵥ) = P(Lᵥ) · ∏ P(C_u)        for every prerequisite u of v
```

One low value deep in the graph multiplies through and degrades everything above it, even
when every skill above is individually fine. **That product is what learning debt is.**

And the search — each probe is chosen to halve the posterior mass over where the root gap lies:

```
v* = argmax [ H(p) − 𝔼[ H(p | observation at v) ] ]
```

Answering correctly at `v` eliminates everything beneath it; answering incorrectly collapses
the candidate set to `v` and below. It is `git bisect`, run on a DAG instead of a commit
history, with noisy observations instead of certain ones. **Five to six questions locate one
broken idea among forty-seven candidates.**

> **Turn the language model off and the diagnosis still runs.** With graphs and probes
> cached, the belief network, probe selection, root search and repair planning are pure
> TypeScript needing no network at all. `lib/scan-engine/` does not import from
> `lib/content/`, and a lint rule enforces it. The model widens subject coverage — it is
> not the product.

Full detail, including the BKT parameters and why the learning rate is pinned to zero
during diagnosis: **[docs/algorithms.md](docs/algorithms.md)**.

## Documentation

| | |
|---|---|
| [docs/algorithms.md](docs/algorithms.md) | The four layers, with the math |
| [docs/architecture.md](docs/architecture.md) | Stack, module boundaries, model-call patterns |
| [docs/data-model.md](docs/data-model.md) | Schema and the three columns that matter |
| [docs/design-system.md](docs/design-system.md) | Palette, motion, and the one rule that governs the UI |

## Running it

```bash
npm install
cp .env.example .env      # ANTHROPIC_API_KEY, DATABASE_URL
npm run db:push
npm run dev
```

```bash
npm test                  # scan-engine suite — no database, no API key required
```

The deterministic core is testable in complete isolation. That is not an accident.

## Built with

Next.js 15 · TypeScript · Tailwind v4 · Drizzle · Postgres · Supabase ·
`@anthropic-ai/sdk` · `claude-opus-5` · Zod · Motion · Vercel

## License

MIT — see [LICENSE](LICENSE).
