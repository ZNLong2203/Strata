/**
 * Verify the load-bearing claim: with the model unreachable, the diagnosis still runs.
 *
 * The README, the docs and the pitch all rest on this, and a claim nobody checks is a
 * claim that quietly stops being true. So this removes the API key from the process,
 * forces offline mode, and drives a full scan on both subjects — asserting not only that a
 * fracture is found but that nothing was authored live along the way.
 *
 *   npm run verify:offline
 *
 * Needs DATABASE_URL. Nothing else.
 */
export {};

process.env.STRATA_OFFLINE = "1";
delete process.env.GEMINI_API_KEY;

const { getGraph } = await import("../lib/graphs");
const { getProbe } = await import("../lib/probes");
const { recordObservation, replayScan } = await import("../lib/session");
const { successorIndex } = await import("../lib/scan-engine/graph");
const { db, schema } = await import("../lib/db");
const { randomUUID } = await import("node:crypto");

let failures = 0;

for (const [subject, target, planted] of [
  ["math", "integration-by-parts", "frac-is-division"],
  ["cs", "recursion", "name-binding"],
] as const) {
  const graph = getGraph(subject, target);
  const succ = successorIndex(graph);
  // Ground truth: the planted gap, plus everything that rests on it. Weakest-link means
  // the whole cone above a broken idea is unperformable, which is what the scan has to find.
  const broken = new Set<string>([planted]);
  const stack: string[] = [planted];
  while (stack.length > 0) {
    const v = stack.pop()!;
    for (const w of succ[v] ?? []) {
      if (broken.has(w)) continue;
      broken.add(w);
      stack.push(w);
    }
  }

  const id = randomUUID();
  await db.insert(schema.sessions).values({
    id, anonId: "offline", subjectId: subject, targetNodeId: target,
    seedQuestion: "offline check", learnerGrade: 12, status: "scanning",
  });

  let authored = 0;
  for (let i = 0; i < 10; i++) {
    const s = await replayScan(id);
    if (!s || s.step.kind !== "probe") break;
    const p = await getProbe(s.step.nodeId, s.step.format, subject);
    if (p.id.endsWith("--live")) authored++;
    const canDo = !broken.has(s.step.nodeId);
    const ans = p.format === "mcq"
      ? (canDo ? p.choices!.find(c => !c.misconceptionId)!.id : p.choices!.find(c => c.misconceptionId)!.id)
      : (canDo ? p.acceptable![0]! : "nope");
    const ch = p.choices?.find(c => c.id === ans);
    await recordObservation({ sessionId: id, nodeId: s.step.nodeId, probeId: p.id,
      correct: p.format === "mcq" ? !ch?.misconceptionId : p.acceptable!.includes(ans),
      optionCount: p.choices?.length, chosenMisconceptionId: ch?.misconceptionId, latencyMs: 7000 });
  }

  const final = await replayScan(id);
  const found = final?.step.kind === "fracture" ? final.step.rootId : final?.step.kind;
  const ok = found === planted && authored === 0;
  console.log(
    `  ${subject.padEnd(5)} probes=${final?.state.asked.length}  authored-live=${authored}  ` +
      `found=${found}  ${ok ? "PASS" : "FAIL"}`,
  );
  if (!ok) failures++;
}

if (failures > 0) {
  console.error(`\n${failures} subject(s) failed the offline check.`);
  process.exit(1);
}
console.log("\nThe diagnosis runs with no model reachable.");
process.exit(0);
