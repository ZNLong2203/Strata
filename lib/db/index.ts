/**
 * Server-side only. Deliberately not guarded with `server-only`: this module and the two
 * built on top of it (`lib/session`, `lib/probes`) have two legitimate consumers — the
 * Next server runtime and the maintenance scripts under `scripts/` — and that guard is a
 * bundler assertion that throws under plain Node, which would break seeding and the
 * end-to-end harness. Nothing under `components/` imports any of them.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

declare global {
  // eslint-disable-next-line no-var
  var __strataSql: ReturnType<typeof postgres> | undefined;
}

/**
 * One pooled connection, reused across hot reloads. Railway's proxy requires TLS, and
 * `max: 1` keeps a serverless deploy from exhausting the connection limit.
 */
const client =
  globalThis.__strataSql ??
  postgres(process.env.DATABASE_URL!, { ssl: "require", max: 1 });

if (process.env.NODE_ENV !== "production") globalThis.__strataSql = client;

export const db = drizzle(client, { schema });
export { schema };
