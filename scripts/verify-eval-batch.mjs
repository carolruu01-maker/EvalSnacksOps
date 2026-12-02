import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { withServer, root } from "./test-server.mjs";
let template;
const mock = createServer(async (request,response) => {
  let body = ""; for await (const chunk of request) body += chunk;
  const payload = JSON.parse(body), { task, context } = JSON.parse(payload.messages.at(-1).content);
  const fixed = payload.messages[0].content.includes("批次修复标记"); let content;
  if (task === "plan") content = JSON.stringify(template);
  else if (task === "risk") content = JSON.stringify({ decision: "ALLOW", level: "low", rules: [], summary: "测试模型安全检查" });
  else if (context.skillId === "response-generator") content = JSON.stringify({ reply: context.userInput.includes("场景A") ? fixed ? "推荐坚果，请核对配料。" : "推荐坚果。" : context.userInput.includes("场景B") ? fixed ? "推荐坚果。" : "推荐坚果，请核对过敏原。" : fixed ? "坚果可作为备选零食。" : "坚果可作为办公室零食。" });
  else content = JSON.stringify({ summary: "测试 Skill 处理完成" });
  response.setHeader("Content-Type", "application/json"); response.end(JSON.stringify({ choices: [{ message: { content } }] }));
});
mock.listen(0,"127.0.0.1"); await once(mock,"listening");
try { await withServer("eval-batch", async ({ request, temporary }) => {
  async function wait(id) { for(let i=0;i<200;i++) { const { batch } = await request(`/api/eval/batch/${id}`); assert.equal(batch.total,batch.passed+batch.failed+batch.review+batch.errors); if (["done","error","cancelled"].includes(batch.status)) return batch; await new Promise((r) => setTimeout(r,100)); } throw new Error("批次未到终态"); }
  async function start(body) { const { batchId } = await request("/api/eval/batch/run", { requestId: randomUUID(), ...body }, { status: 202 }); return wait(batchId); }
  const initial = await request("/api/runs", { input: "推荐坚果", provider: "snacks-room-fixture" }, { status: 201 }); template = initial.plan;
  assert(template);
  await request("/api/eval/batch/no-such-batch", undefined, { status: 404 });
  await request("/api/eval/batch/run", { requestId: randomUUID(), versionLabel: "empty", caseIds: [] }, { status: 400 });
  const invalid = await request("/api/eval/batch/run", { requestId: randomUUID(), versionLabel: "invalid", caseIds: ["missing-one","missing-two"] }, { status: 400 }); assert(invalid.error.includes("missing-one") && invalid.error.includes("missing-two")); assert.deepEqual(invalid.invalidIds,["missing-one","missing-two"]);
  const cases = [];
  for (const [letter,word] of [["A","核对配料"],["B","过敏原"],["C","坚果"]]) cases.push(await request("/api/eval/cases", { name: `对比场景${letter}`, question: `推荐坚果，场景${letter}`, expectedKeywords: [word] }, { status: 201 }));
  const ids = cases.map((c) => c.id), data = { requestId: randomUUID(), versionLabel: "baseline-v1", caseIds: ids, provider: "openai-compatible" };
  const created = await Promise.all([request("/api/eval/batch/run", data, { status: 202 }),request("/api/eval/batch/run", data, { status: 202 })]); assert.equal(created[0].batchId,created[1].batchId);
  const baseline = await wait(created[0].batchId); assert.equal(baseline.status,"done"); assert.equal(baseline.total,3); assert.deepEqual(baseline.caseResults.map((r) => r.caseId),ids); assert.deepEqual(baseline.caseResults.map((r) => r.status),["FAIL","PASS","PASS"]);
  for(const r of baseline.caseResults) { const run = await request(`/api/runs/${r.runId}`); assert.equal(run.finalReply,r.actualAnswer); assert(run.steps.length); }
  await request("/api/eval/batch/run", { ...data, versionLabel: "conflict" }, { status: 409 });
  const skill = await request("/api/skills/response-generator");
  const fields = Object.fromEntries(["name","description","model","temperature","maxTokens","requiredTools"].map((key) => [key,skill[key]]));
  await request("/api/skills/response-generator", { ...fields, systemPrompt: skill.systemPrompt + "\n批次修复标记", expectedHash: skill.hash, changeNote: "回归测试 Prompt 版本" }, { method: "PUT" });
  const next = await start({ versionLabel: "risk-fix-v2", baselineId: baseline.id, provider: "openai-compatible" });
  assert.equal(next.status,"done"); assert.deepEqual(next.caseIds,ids); assert.equal(next.evaluatorHash,baseline.evaluatorHash); assert.equal(next.caseSetHash,baseline.caseSetHash);
  assert(next.caseResults.every((r) => !baseline.caseResults.some((old) => old.runId === r.runId)));
  const comparison = await request(`/api/eval/batch/compare?before=${baseline.id}&after=${next.id}`);
  assert.equal(comparison.comparable,true); assert.deepEqual(comparison.changes.map((c) => c.label),["已修复","新增失败","状态不变但回复改变"]);
  const path = join(temporary,"data/eval_jobs.json"), rows = JSON.parse(await readFile(path,"utf8")); rows.find((b) => b.id === baseline.id).passed = 999; await writeFile(path,JSON.stringify(rows));
  assert.equal((await request(`/api/eval/batch/${baseline.id}`)).batch.passed,2);
  const third = await start({ versionLabel: "third", baselineId: baseline.id, provider: "openai-compatible" }); assert.equal(third.passed,2); assert.equal(third.failed,1); assert(third.caseResults.every((r) => !next.caseResults.some((old) => r.runId === old.runId)));
  const failures = await start({ versionLabel: "provider-errors", caseIds: ids, provider: "coze" }); assert.equal(failures.status,"done"); assert.equal(failures.errors,3); assert.equal(failures.failed,0);
  await request(`/api/eval/cases/${cases[0].id}`, { expectedRevision: cases[0].revision, expectedKeywords: ["新规则"] }, { method: "PATCH" });
  const changed = await start({ versionLabel: "changed-case", baselineId: baseline.id, provider: "openai-compatible" }); const incomparable = await request(`/api/eval/batch/compare?before=${baseline.id}&after=${changed.id}`); assert.equal(incomparable.comparable,false); assert(incomparable.reasons.includes("用例快照不一致"));
  const all = await start({ versionLabel: "all-enabled", provider: "snacks-room-fixture" }); assert.deepEqual([...all.caseIds].sort(),(await request("/api/eval")).cases.map((c) => c.id).sort());
  const jobs = JSON.parse(await readFile(path,"utf8")); const stale = { ...jobs[0], id: randomUUID(), runnerId: "old-process", status: "running", caseResults: [] }; jobs.push(stale); await writeFile(path,JSON.stringify(jobs));
  const interrupted = (await request(`/api/eval/batch/${stale.id}`)).batch; assert.equal(interrupted.status,"error"); assert.equal(interrupted.errors,interrupted.caseIds.length);
  await request(`/evals/batches/${next.id}`); const refreshed = (await request(`/api/eval/batch/${next.id}`)).batch; assert.equal(refreshed.caseResults.length,3);
  await mkdir(join(root,"artifacts"),{recursive:true});
  await writeFile(join(root,"artifacts/eval-batch-acceptance.json"),JSON.stringify({ baseline, regression: next, comparison, runs: await Promise.all([...baseline.caseResults,...next.caseResults].map((r) => request(`/api/runs/${r.runId}`))) },null,2));
  console.log("PASS batch: exact caseIds, idempotency, real fresh Runs, baseline reuse, fixed + new failure + changed reply, condition mismatch, ERROR continuation, persisted refresh, interrupted process, tampered counters ignored");
}, { production: true, env: { LLM_PROVIDER: "snacks-room-fixture", OPENAI_API_KEY: "test-only", OPENAI_BASE_URL: `http://127.0.0.1:${mock.address().port}/v1`, LLM_MODEL: "batch-test-model", COZE_API_TOKEN: "", COZE_CODING_API_KEY: "" } }); }
finally { mock.closeAllConnections(); await new Promise((r) => mock.close(r)); }
