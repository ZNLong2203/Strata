# Architecture

## Stack

| Layer | Choice |
|---|---|
| Framework | Next.js 15 (App Router) · TypeScript |
| UI | Tailwind v4 · shadcn/ui |
| Motion | Motion (framer-motion) · Canvas 2D for the depth gauge |
| Database | Postgres (Railway) · Drizzle ORM |
| Model | `@google/genai` · Gemini 3.1 Pro / 3.5 Flash · structured outputs via Zod |
| Auth | Anonymous session cookie — no signup |
| Hosting | Vercel |

## Shape

```
┌──────────────────────────────────────────────────────────────────────┐
│  BROWSER                                                             │
│    Seed → Scan → Fracture → Repair → Prove                           │
│              ▲  │                                                    │
│  DrillGauge ─┘  ▼  server action: submitAnswer()                     │
└─────────────────┬────────────────────────────────────────────────────┘
                  │
┌─────────────────▼────────────────────────────────────────────────────┐
│  SERVER                                                              │
│   ┌────────────────────────────────────────────────────────────┐     │
│   │  lib/scan-engine/     ← deterministic · never calls a model │     │
│   │    belief.ts    weakest-link + Bayesian Knowledge Tracing  │     │
│   │    select.ts    entropy-greedy probe selection              │     │
│   │    repair.ts    weakest-path DP over the DAG                │     │
│   │    graph.ts     topo sort · ancestors · invariants          │     │
│   └────────────────────────────────────────────────────────────┘     │
│            │                              │                          │
│   ┌────────▼───────────┐        ┌─────────▼──────────┐               │
│   │  lib/content/      │        │  lib/sims/         │               │
│   │  calls Gemini      │        │  hand-built React  │               │
│   └────────────────────┘        └────────────────────┘               │
└─────────────────┬────────────────────────────────────────────────────┘
                  │
        ┌─────────┴─────────┐
        ▼                   ▼
    Postgres           Gemini API
```

`lib/scan-engine/` does not import from `lib/content/`. That is enforced by a lint rule,
and it is what makes the claim *"turn the model off and the diagnosis still runs"* literally
true rather than rhetorical.

## Layout

```
app/
  page.tsx                       landing
  scan/page.tsx                  three ways in: photo, typed, or a curated question
  scan/[sessionId]/page.tsx      the drill
  scan/[sessionId]/fracture/     the result
  scan/[sessionId]/repair/       rebuild, bottom-up
  scan/[sessionId]/prove/        the original question, again
  scan/[sessionId]/map/          the technical view — the only place the graph appears
  teacher/                       one cohort's fractures on a single cross-section
  api/health/                    what this deployment can actually do
  actions/                       server actions — grading and authoring happen here
lib/
  scan-engine/                   deterministic core (unit tested, no network)
  content/
    client.ts                    the one model call, with schema, retries and accounting
    locate.ts                    question → subject → node, or grow the graph
    graph-synth.ts               build or extend a prerequisite DAG, behind three guards
    probe-author.ts              questions that isolate one node
    lesson-author.ts             repair steps aimed at the misconception revealed
    prove-author.ts              the four options on the closing screen
    read-homework.ts             read a photo of marked work
    validate.ts                  guards against generated output
  math.ts                        typesetting, server-side
  sims/                          the hand-built simulation catalogue
  db/                            Drizzle schema + client
data/seed/                       committed graphs — the demo path reads these
components/
  Sheet.tsx                      the frame every screen sits in
  DrillGauge.tsx                 the core log
  DamageChain.tsx                the fracture result
  Typeset.tsx                    any model-authored string, with its maths rendered
  sims/                          FractionBar · NumberLine · StackFrames · NameBinding
scripts/                         seeding, authoring and verification — see below
docs/
```

## Scripts

| Command | What it does |
|---|---|
| `npm run seed [subject]` | Load the reviewed graphs and author a probe for every node |
| `npm run seed:classroom` | Scan a demo cohort through the real engine. No model calls |
| `npm run sim:scan <subject> [node]` | Drive the engine against a simulated learner |
| `npm run verify:offline` | Prove the diagnosis runs with the model unreachable |
| `npm run repair:latex` | Put back backslashes `JSON.parse` ate out of authored LaTeX |
| `npm run spend` | Where the model calls went, by day and by kind |
| `npx tsx scripts/enrich-seed.ts <subject>` | One-off: bring every node to three misconceptions |
| `npx tsx scripts/rate-fragility.ts <subject>` | One-off: rank concepts by how silently they fail |
| `npx tsx scripts/retypeset.ts [--write]` | One-off: convert stored probes to typeset maths |

The last three are authoring passes, not part of running the app. They are kept because
regenerating content is the expensive operation and each documents a decision — how
misconceptions were sourced, how fragility was ranked, how the maths was recovered.

## Model calls

Every call goes through one helper, so schema handling, retries and the fallback to
seeded content live in one place.

```ts
// lib/content/client.ts
export async function structured<T extends z.ZodType>(args: {
  system: string;   // byte-stable across calls, for the provider's implicit prefix cache
  user: string;     // everything that varies lives here
  schema: T;
  effort?: "low" | "high";
}): Promise<z.infer<T>> {
  const response = await client().models.generateContent({
    model: args.effort === "high" ? MODELS.reasoning : MODELS.fast,
    contents: args.user,
    config: {
      systemInstruction: args.system,
      responseMimeType: "application/json",
      responseJsonSchema: z.toJSONSchema(args.schema, { target: "draft-7" }),
      thinkingConfig: { thinkingLevel: args.effort === "high" ? "HIGH" : "LOW" },
    },
  });
  return args.schema.parse(JSON.parse(response.text));   // declared once, enforced twice
}
```

The schema is written once and used twice — converted to JSON Schema to constrain
decoding, then re-parsed on the way back. Constrained decoding makes malformed output
unlikely, not impossible, and a probe that came back with three options where four were
requested would silently corrupt the guess rate the belief update divides by.

Two other things matter here. The system instruction must not vary by a byte between
calls or the provider's implicit prefix cache never hits — session ids and timestamps
belong in `user`. And effort is matched to the work: probe authoring runs fast because a
learner is watching a spinner, graph synthesis runs on the reasoning model because it is
hard and happens offline during seeding.

## Growing the graph

A typed or photographed question is classified, then matched against the graph by embedding.
Three outcomes:

| | |
|---|---|
| **matched** | The skill is already on a graph. Two to four seconds, no synthesis |
| **extended** | The subject is covered but this skill is not. The graph grows upward to reach it and the extension is written back — about ten seconds, once, ever |
| **declined** | Outside mathematics and computer science, or not schoolwork at all |

The graph compounds: the first person to ask about determinants pays for the extension, and
everyone after them gets it instantly. Extension runs on the fast model — measured head to
head against the reasoning model on the same task, both produced the same three nodes, the
same anchoring into the existing graph and the same valid topology, in 6 seconds against 58.

### Locating a typed question

Cosine similarity finds the nearest node. It cannot tell you whether that node *covers* the
question, and the difference matters because the fracture screen names the skill it thinks
you failed — naming the wrong one is visible and undermines everything after it.

Measured across fourteen real questions, the one clear mis-match ("why is the derivative of
sin x cos x" landing on *the derivative of eˣ*, because the graph holds no trig derivatives
at all) scored 0.70, while correct matches scored 0.67, 0.73 and 0.74. The wrong answer sits
inside the range of right ones, so no threshold separates them.

Hence three bands. Above 0.80, take the nearest node. Below 0.66, grow the graph. In
between — where both the good and the bad matches live — one cheap call is spent asking
which of the top three concepts the question actually requires, or none of them. It sees a
shortlist rather than only the leader, because rejecting the nearest node while a perfect
fit sits second grows a duplicate of something the graph already holds.

Typed input is a student's text, never an instruction. The classifier is told so explicitly,
and it declines requests addressed to it, bare topics, study advice and nonsense — checked
against seven adversarial inputs including three injection attempts.

### Failure is expected, and handled

`ContentUnavailable` is thrown when authoring cannot produce something usable — no API
key, repeated schema violations, a validation failure that survives a retry. Callers fall
back to seeded content rather than surfacing an error, which is why the demo path holds
with no network at all.

Generated probes are validated beyond their schema before a learner ever sees them:
exactly one correct option, every distractor tagged with a *distinct* known misconception,
no duplicate option text. That last set of checks is not tidiness — two distractors
embodying the same wrong idea means the learner's choice no longer identifies which idea
they hold, and the repair lesson loses the thing it is written against.

## What a session carries

A session stores its question, the id of the curated question it came from when it came from
one, and the four options the Prove screen will show. The last two exist because of the same
mistake made twice.

Prove matched a session to its question by comparing the *text*, which broke the moment the
seeded questions were rewritten as LaTeX — every older scan started 404ing on its own final
screen. And it only ever looked in the curated list, so a scan started by typing a question
or photographing homework could never reach Prove at all: 100 of 108 sessions, and both of
the entry points the product is actually built around.

Curated questions keep hand-written options — this is the one answer in the product that
must be right. Anything typed or photographed has them written once, on first visit, and
stored, so a reload shows the same four in the same order rather than a fresh question
wearing the old one's clothes.

## Scan state is replayed, not stored

The engine is deterministic, so the same graph, learner grade and ordered observations
always reproduce the same beliefs, the same posterior and the same next question. A scan
therefore persists nothing but its observations — eight rows — and `replayScan` folds them
back through `startScan`.

Storing a serialised belief state per step would be more code and one more thing to get
wrong: the snapshot and the engine's own idea of the state drift apart the moment the
model changes, and the bug surfaces as a diagnosis that silently stops matching its own
explanation. Replay cannot drift, because there is only ever one source of truth.

Answers are graded on the server. The correct option never reaches the browser — otherwise
anyone reading the page source is grading their own diagnosis.

## Running locally

```bash
npm install
cp .env.example .env       # add GEMINI_API_KEY and DATABASE_URL
npm run db:push
npm run dev
```

`npm test` runs the scan-engine suite. It needs no database and no API key — the
deterministic core is testable in isolation, which is the point.
