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
  scan/page.tsx                  seed a failed question
  scan/[sessionId]/page.tsx      the drill
  scan/[sessionId]/fracture/     the result
  scan/[sessionId]/repair/       rebuild, bottom-up
  scan/[sessionId]/prove/        the original question, again
  actions/                       server actions
lib/
  scan-engine/                   deterministic core (unit tested)
  content/                       model calls, guarded
  sims/                          interactive repair components
  db/                            Drizzle schema + client
data/seed/                       committed graphs — the demo path reads these
components/
  DrillGauge.tsx                 the depth gauge
  DamageChain.tsx                the fracture result
docs/
```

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

## Running locally

```bash
npm install
cp .env.example .env       # add GEMINI_API_KEY and DATABASE_URL
npm run db:push
npm run dev
```

`npm test` runs the scan-engine suite. It needs no database and no API key — the
deterministic core is testable in isolation, which is the point.
