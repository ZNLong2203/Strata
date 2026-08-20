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
