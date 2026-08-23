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

Two subjects, one engine. A student who cannot write a recursive function is told the
problem is not recursion: it is that they think a variable is a box you put values into,
which has been quietly true since they were thirteen.

## Bring your own question

Three ways in, in the order they are actually used:

**A photo of your marked work.** Nobody types an integral into a diagnostic tool at eleven
at night — they have a picture of a test with red marks on it. Strata reads the page, keeps
only the questions marked wrong, and starts there. About four seconds.

**Type or paste it.** Any maths question from arithmetic to calculus, or any programming
question. The skill is matched against the graph by embedding; two to four seconds when it
is already there.

**Or pick one of five.** Curated, and the only path that touches nothing external at all.

### The graph grows

When a question lands on a skill no graph covers, the graph extends upward to reach it and
the extension is written back. That costs about a minute — once, ever, for everyone. The
second student to ask about determinants gets the first student's graph.

Two subjects, deliberately. The machinery synthesised a 28-node chemistry graph reaching
back to grade 1 during testing, and it is switched off anyway: fragility ratings,
misconceptions and grade placements are the difference between a diagnosis and a guess, and
those were reviewed by hand for mathematics and computer science. Anything else is turned
away by name rather than answered badly.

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
| 1b · Authoring | LLM | Probes whose every distractor is a named misconception; validated before use |
| 2 · Belief network | **no LLM** | Weakest-link over the graph, updated by Bayesian Knowledge Tracing |
| 3 · Probe selection | **no LLM** | Entropy-greedy binary search over a partial order |
| 4 · Authoring | LLM | Writes isolating questions and repair lessons |

The core idea, as one equation — you can perform `v` only as well as the shakiest thing
it stands on:

```
P(Cᵥ) = min( P(Lᵥ), min P(C_u) )      over every prerequisite u of v
```

One broken idea deep in the graph caps everything above it, however solid each of those
skills is on its own. **That cap is what learning debt is.**

And the search — each probe is chosen to halve the posterior mass over where the root gap lies:

```
v* = argmax [ H(p) − 𝔼[ H(p | observation at v) ] ]
```

Answering correctly at `v` eliminates everything beneath it; answering incorrectly collapses
the candidate set to `v` and below. It is `git bisect`, run on a DAG instead of a commit
history, with noisy observations instead of certain ones.

Measured against simulated learners with a planted gap, over 400 randomised runs each:

| subject | planted gap | exact | exact or adjacent | probes |
|---|---|---|---|---|
| maths | grade-6 "a fraction is a division" | **70%** | **94%** | 6.2 |
| maths | mean over 14 planted gaps | 65% | 85% | 6.5 |
| CS | grade-7 "a variable is a box" | 63% | 88% | 5.4 |
| CS | mean over 10 planted gaps | **71%** | **90%** | 5.3 |

The CS graph scores higher because it is smaller — 20 candidates beneath recursion against
40 beneath integration by parts. Fewer hypotheses, same eight questions.

Eight questions cannot be certain about one node in forty when a quarter of multiple-choice
answers are guesses — so the tool reports its confidence rather than pretending. The number
that matters for a learner is the second column: the damage chain shows a chain, and landing
on the neighbouring link still puts them in the right place, with the repair path running
through the real gap either way.

> **Turn the language model off and the diagnosis still runs.** With graphs and probes
> cached, the belief network, probe selection, root search and repair planning are pure
> TypeScript needing no network at all. `lib/scan-engine/` does not import from
> `lib/content/`. The model widens subject coverage — it is not the product.
>
> That is checked rather than asserted: `npm run verify:offline` deletes the API key from
> the process, forces offline mode, and drives a full scan on both subjects, failing if a
> single question had to be authored live. Both currently locate their planted gap exactly,
> in five questions, with zero live authoring.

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
cp .env.example .env      # GEMINI_API_KEY, DATABASE_URL
npm run db:push
npm run dev
```

```bash
npm test                          # 44 tests — no database, no API key required
npm run sim:scan math reciprocal  # drive the engine against a simulated learner
npm run verify:offline            # prove the diagnosis runs with the model unreachable
npm run repair:latex              # restore LaTeX backslashes JSON.parse swallowed
npm run spend                     # where the model calls went, by day and by kind
npm run seed                      # load the reviewed graphs and author their probes
npm run seed:classroom            # scan a demo cohort for /teacher. No model calls
```

The suite covers three things and needs nothing external for any of them: the scan engine
(belief network, probe selection, repair planning), the guards that stand between generated
output and the diagnosis, and the typesetting — including that text around an expression is
escaped and that `\href` cannot become a link, because these strings are written by a model.

The deterministic core is testable in complete isolation. That is not an accident — the
accuracy figures above come from `npm test`, which plants a known gap, answers with the
full guess-and-slip noise, and checks what comes back.

## Classroom view

`/teacher` puts one cohort's fractures on a single cross-section. Twelve of twenty-four
students broke in grade 6–7, most on the same idea — a different fact from "some of them are
struggling", and a different lesson plan.

It leads with a grade band rather than a concept on purpose: naming the exact node is right
about two thirds of the time, naming the right bed about nine tenths, and a teacher needs
the reliable claim. Run `npm run seed:classroom` to scan a demo cohort — simulated students,
real engine, real stored probes, real answer noise, and every verdict stored as it came out.
It makes no model calls.

## What it costs to run

Almost all of the model spend on this project was content authored once and stored, and it
is worth separating from what a user costs:

| | calls |
|---|---|
| A scan on a seeded subject, start to fracture | **0** |
| Typing your own question | +2 — classify, then one embedding |
| A photo of marked work | +1 |
| Repair, when no step has been seen before | +5, then cached for everyone after |
| Repair, when the steps are already cached | **0** |
| A skill nobody has ever asked about | +1, once, ever, for that skill |

Repair lessons are keyed on concept and misconception rather than on session, because a
lesson is written against a wrong idea, not against a person. `npm run spend` prints the
breakdown by kind and by day.

## Deploying

`GET /api/health` reports what a deployment can actually do — database reachable, subjects
seeded, classroom cohort present, sample photo fetchable — and returns 503 when any of it is
missing, with the command that fixes it. It reports capability, never configuration: whether
a key is set, never what it is.

It exists because the difference between a laptop and a deployment is the worst place for a
bug to live, and this project shipped one: the sample photo was read from `public/` on disk,
which works locally and fails in production, because files there are served by the CDN and
are not on the serverless function's filesystem. Nothing in the UI could have told you that.



The app is a standard Next.js project with two environment variables. On Vercel: import
the repository, set `GEMINI_API_KEY` and `DATABASE_URL`, and deploy — `vercel.json` pins
the region to `sin1` so the app sits next to the database rather than a continent away.

Run `npm run seed` once against the deployment's database to load the reviewed graphs and
probes. Until that finishes the app still works, but it authors probes live instead of
reading them, which is slower and puts the demo path on a network round-trip.

## Built with

Next.js 15 · TypeScript · Tailwind v4 · Drizzle · Postgres ·
`@google/genai` · `gemini-3.1-pro-preview` · `gemini-3.5-flash` · `gemini-embedding-2` ·
Zod · Motion · Vercel

## License

MIT — see [LICENSE](LICENSE).
