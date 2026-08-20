# Architecture

## Stack

| Layer | Choice |
|---|---|
| Framework | Next.js 15 (App Router) · TypeScript |
| UI | Tailwind v4 · shadcn/ui |
| Motion | Motion (framer-motion) · Canvas 2D for the depth gauge |
| Database | Postgres (Supabase) · Drizzle ORM |
| Model | `@anthropic-ai/sdk` · `claude-opus-5` · structured outputs via Zod |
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
│   │    belief.ts    noisy-AND + Bayesian Knowledge Tracing      │     │
│   │    select.ts    entropy-greedy probe selection              │     │
│   │    repair.ts    weakest-path DP over the DAG                │     │
│   │    graph.ts     topo sort · ancestors · invariants          │     │
│   └────────────────────────────────────────────────────────────┘     │
│            │                              │                          │
│   ┌────────▼───────────┐        ┌─────────▼──────────┐               │
│   │  lib/content/      │        │  lib/sims/         │               │
│   │  calls Claude      │        │  hand-built React  │               │
│   └────────────────────┘        └────────────────────┘               │
└─────────────────┬────────────────────────────────────────────────────┘
                  │
        ┌─────────┴─────────┐
        ▼                   ▼
    Postgres           Claude API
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

Every call goes through one helper so prompt caching stays stable and cost stays observable.

```ts
// lib/content/client.ts
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";

const client = new Anthropic();

export async function structured<T extends z.ZodTypeAny>(args: {
  system: string;   // byte-stable across calls, or the cache never hits
  user: string;     // everything that varies lives here
  schema: T;
  effort?: "low" | "medium" | "high";
}): Promise<z.infer<T>> {
  const res = await client.messages.parse({
    model: "claude-opus-5",
    max_tokens: 16000,
    thinking: { type: "adaptive" },
    output_config: {
      effort: args.effort ?? "medium",
      format: zodOutputFormat(args.schema),
    },
    system: [{ type: "text", text: args.system, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: args.user }],
  });

  if (!res.parsed_output) throw new Error("structured output failed to parse");
  return res.parsed_output;
}
```

Three things matter here. The system prompt must not vary by a single byte between calls
or `cache_read_input_tokens` stays at zero — session ids and timestamps belong in `user`.
Probe authoring runs at `effort: "low"` because it is easy and latency-sensitive; graph
synthesis runs at `"high"` because it is hard and happens offline during seeding. And
`claude-opus-5` thinks by default — `budget_tokens` is rejected, and assistant prefill is
not available.

## Running locally

```bash
npm install
cp .env.example .env       # add ANTHROPIC_API_KEY and DATABASE_URL
npm run db:push
npm run dev
```

`npm test` runs the scan-engine suite. It needs no database and no API key — the
deterministic core is testable in isolation, which is the point.
