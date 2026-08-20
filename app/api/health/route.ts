import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { count, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { SUPPORTED_SUBJECTS } from "@/lib/graphs";

export const dynamic = "force-dynamic";

/**
 * What this deployment can actually do, right now.
 *
 * Exists because a difference between a laptop and a deployment is the worst place for a
 * bug to live, and this project has one class of them: the sample photo was read from
 * `public/` on disk, which works locally and fails in production because files there are
 * served by the CDN and are not on the function's filesystem. Nothing in the UI could tell
 * you that — the button simply died.
 *
 * Reports capability, never configuration. Whether a key is set, never what it is.
 */
export async function GET() {
  const checks: Record<string, unknown> = {};
  let ok = true;

  const fail = (name: string, detail: string) => {
    checks[name] = { ok: false, detail };
    ok = false;
  };

  // ── database ─────────────────────────────────────────────────────────
  try {
    const [nodes] = await db.select({ n: count() }).from(schema.skillNodes);
    const [probes] = await db.select({ n: count() }).from(schema.probes);
    const subjects = await db.select().from(schema.subjects);

    checks.database = {
      ok: true,
      nodes: nodes?.n ?? 0,
      probes: probes?.n ?? 0,
      subjects: subjects.map((s) => ({ id: s.id, seeded: s.seeded })),
    };

    // A subject with no stored probes authors every question live: slow, and it puts the
    // demo path on a network round-trip it is supposed to avoid.
    const unseeded = Object.keys(SUPPORTED_SUBJECTS).filter(
      (id) => !subjects.some((s) => s.id === id && s.seeded),
    );
    if (unseeded.length > 0) {
      fail("seeded", `run: npm run seed — missing ${unseeded.join(", ")}`);
    } else {
      checks.seeded = { ok: true };
    }

    const [cohort] = await db
      .select({ n: count() })
      .from(schema.sessions)
      .where(eq(schema.sessions.anonId, "demo-class"));
    checks.classroom =
      (cohort?.n ?? 0) > 0
        ? { ok: true, students: cohort!.n }
        : { ok: false, detail: "run: npm run seed:classroom — /teacher will be empty" };
    if ((cohort?.n ?? 0) === 0) ok = false;
  } catch (error) {
    fail("database", error instanceof Error ? error.message.slice(0, 120) : "unreachable");
  }

  // ── the sample photo, fetched the way the action fetches it ──────────
  try {
    const headerList = await headers();
    const host = headerList.get("x-forwarded-host") ?? headerList.get("host");
    const proto =
      headerList.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
    const response = await fetch(`${proto}://${host}/sample-quiz.jpg`, { cache: "no-store" });
    const bytes = response.ok ? (await response.arrayBuffer()).byteLength : 0;

    if (!response.ok || bytes < 1000) {
      fail("sampleImage", `origin returned ${response.status}, ${bytes} bytes`);
    } else {
      checks.sampleImage = { ok: true, origin: `${proto}://${host}`, bytes };
    }
  } catch (error) {
    fail("sampleImage", error instanceof Error ? error.message.slice(0, 120) : "unreachable");
  }

  // ── content layer: whether it can run, never how it is configured ────
  checks.contentLayer = process.env.GEMINI_API_KEY
    ? { ok: true, note: "typed questions and photo upload available" }
    : { ok: true, note: "no key set — seeded questions still run, typed and photo will not" };

  return NextResponse.json({ ok, checks }, { status: ok ? 200 : 503 });
}
