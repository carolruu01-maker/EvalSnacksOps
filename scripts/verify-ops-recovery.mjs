import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { withServer } from "./test-server.mjs";
await withServer("ops-recovery", async ({ request, temporary }) => {
  const failures = [];
  const check = (name, fn) => { try { fn(); console.log(`PASS ${name}`); } catch (e) { failures.push(`${name}: ${e.message}`); } };
  const risk = await request("/api/skills/risk-check");
  const disabled = await request("/api/skills/risk-check", { enabled: false, expectedHash: risk.hash }, { method: "PATCH" });
  const bad = await request("/api/runs", { input: "推荐坚果" }, { status: 201 }); assert.equal(bad.status, "BLOCKED");
  await request("/api/skills/risk-check", { enabled: true, expectedHash: disabled.hash }, { method: "PATCH" });
  assert((await request("/api/improvements", {})).some((r) => r.evidenceIds.includes(`run:${bad.id}`)));
  await request(`/api/runs/${bad.id}/handoff`, {}, { status: 201 });
  const clustered = await request("/api/improvements", {});
  check("handoff keeps original failure evidence", () => assert(clustered.some((r) => r.evidenceIds.includes(`run:${bad.id}`))));
  const good = await request("/api/runs", { input: "推荐坚果" }, { status: 201 }); assert.equal(good.status, "SUCCESS");
  await request(`/api/runs/${good.id}/handoff`, {}, { status: 201 });
  assert(!(await request("/api/improvements", {})).some((r) => r.evidenceIds.includes(`run:${good.id}`)), "normal handoff must not become a Bad Case");
  const rating = await request("/api/ratings", { runId: good.id, score: 1, reviewer: "恢复测试" }, { status: 201 });
  const improvement = (await request("/api/improvements")).find((r) => r.evidenceIds.includes(`rating:${rating.id}`));
  const generate = () => request("/api/improvements/generate-prompt", { improvementId: improvement.id, skillId: "response-generator" });
  const generated = await generate();
  const journal = join(temporary, "data/improvements.json");
  async function markInterrupted() { const rows = JSON.parse(await readFile(journal, "utf8")); rows.find((r) => r.id === improvement.id).draft.status = "applying"; await writeFile(journal, JSON.stringify(rows)); }
  // Simulate process interruption after journal creation, before Skill commit.
  await markInterrupted();
  const before = await request("/api/skills/response-generator");
  const edited = await request("/api/skills/response-generator", { enabled: !before.enabled, expectedHash: before.hash }, { method: "PATCH" });
  const payload = { improvementId: improvement.id, draftId: generated.improvement.draft.id, confirmed: true };
  const stale = await request("/api/improvements/apply-prompt", payload, { status: 409 }); assert.equal(stale.code, "STALE_SKILL");
  assert.equal((await request("/api/skills/response-generator")).hash, edited.hash);
  const after = (await request("/api/improvements")).find((r) => r.id === improvement.id);
  check("interrupted stale draft becomes regeneratable", () => { assert.equal(after.draft.status, "draft"); assert(after.history.some((h) => h.action === "recovery-conflict")); });
  if (!failures.length) {
    const replacement = await generate(); assert.notEqual(replacement.improvement.draft.id, generated.improvement.draft.id);
    const nextPayload = { improvementId: improvement.id, draftId: replacement.improvement.draft.id, confirmed: true };
    await request("/api/improvements/apply-prompt", nextPayload);
    const committed = await request("/api/skills/response-generator");
    const versions = await request("/api/skills/response-generator/versions");
    // Simulate lost final journal write after the Skill already committed.
    await markInterrupted(); await request("/api/improvements/apply-prompt", nextPayload);
    assert.equal((await request("/api/skills/response-generator")).hash, committed.hash);
    assert.equal((await request("/api/skills/response-generator/versions")).length, versions.length);
    console.log("PASS regenerate after conflict; retry after committed Skill does not rewrite or duplicate snapshots");
  }
  assert.deepEqual(failures, []);
}, { production: true, env: { LLM_PROVIDER: "snacks-room-fixture" } });
