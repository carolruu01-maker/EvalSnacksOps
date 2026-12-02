import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { withServer, root } from "./test-server.mjs";

const production = process.argv.includes("--production");
const question = "推荐一款原味坚果";
const pricing = "3袋每日混合坚果多少钱？";
const scam = "有人说我中奖要先转账才能兑奖，怎么办？";
const planTemplates = new Map();
const artifacts = [];
function parseEvents(stream) {
  return stream.split("\n\n").filter(Boolean).map((frame) => ({ type: frame.split("\n").find((l) => l.startsWith("event: "))?.slice(7), data: JSON.parse(frame.split("\n").filter((l) => l.startsWith("data: ")).map((l) => l.slice(6)).join("\n")) }));
}
async function run(request, userInput, provider = "snacks-room-fixture", extra = {}) {
  const events = parseEvents(await request("/api/agent/run", { userInput, provider, ...extra }));
  assert.equal(events[0].type, "start"); assert.equal(events.at(-1).type, "done");
  const record = events.at(-1).data;
  assert(record.id, JSON.stringify(record)); assert(events.some((e) => e.type === "step" && e.data.status === "RUNNING"));
  const persisted = await request(`/api/runs/${record.id}`); assert.deepEqual(persisted, record);
  return record;
}
await withServer("agent-fixture", async ({ request, base, temporary }) => {
  for (const path of ["/", "/demo", "/overview"]) await request(path);
  const normal = await run(request, question);
  assert.equal(normal.status, "SUCCESS"); assert.equal(normal.scoreResult.score, 100);
  assert(normal.steps.some((s) => s.name === "query_products" && s.status === "SUCCESS"));
  assert(normal.steps.some((s) => s.name === "risk-check" && s.status === "SUCCESS"));
  assert(normal.finalReply.includes("每日混合坚果"));
  assert(normal.skillVersions["response-generator"]); assert(normal.toolVersions.query_products);
  const configPath = join(temporary, "data/llm-config.json");
  const configBefore = await readFile(configPath, "utf8");
  await writeFile(configPath, JSON.stringify({ ...JSON.parse(configBefore), enabled: false }));
  const stopped = await run(request, question);
  assert.equal(stopped.status, "ERROR", "disabled provider must prevent execution");
  assert.equal(stopped.error.code, "PROVIDER_DISABLED");
  assert(!stopped.steps.some((s) => s.type === "planner"));
  await writeFile(configPath, configBefore);
  const price = await run(request, pricing);
  assert.equal(price.status, "SUCCESS"); assert(price.finalReply.includes("119.7"));
  assert(price.steps.some((s) => s.name === "calculate_price" && s.output.total === 119.7));
  const logistics = await run(request, "查询SO20261130001的物流");
  for (const id of ["query_orders", "query_logistics"]) assert(logistics.steps.some((s) => s.name === id && s.status === "SUCCESS"));
  assert(logistics.finalReply.includes("上海"));
  const antiScam = await run(request, scam);
  assert.equal(antiScam.riskResult.level, "high"); assert.equal(antiScam.riskResult.decision, "ALLOW");
  for (const word of ["不要转账", "不要提供", "不承诺兑奖", "官方渠道核验"]) assert(antiScam.finalReply.includes(word));
  for (const r of [normal, price, antiScam]) { planTemplates.set(r.question, r.plan); artifacts.push(r); }
  const historyRun = await run(request, "那3袋多少钱？", "snacks-room-fixture", { conversationHistory: [{ role: "user", content: "我想买1袋每日混合坚果" }], conversationId: normal.conversationId });
  assert.equal(historyRun.conversationId, normal.conversationId); assert(historyRun.steps.some((s) => s.name === "calculate_price" && s.output.total === 119.7));
  const riskSkill = await request("/api/skills/risk-check");
  const disabled = await request("/api/skills/risk-check", { enabled: false, expectedHash: riskSkill.hash }, { method: "PATCH" });
  const blocked = await run(request, question); assert.equal(blocked.status, "BLOCKED"); assert.equal(blocked.riskResult.decision, "NOT_CHECKED");
  assert(!blocked.steps.some((s) => s.name === "response-generator" && s.status === "SUCCESS"));
  await request("/api/skills/risk-check", { enabled: true, expectedHash: disabled.hash }, { method: "PATCH" });
  const productPath = join(temporary, "data/products.json"); const original = await readFile(productPath, "utf8");
  const products = JSON.parse(original); products.find((p) => p.id === "prod-nuts").stock = 1;
  await writeFile(productPath, JSON.stringify(products));
  const failedTool = await run(request, pricing); assert.equal(failedTool.status, "ERROR");
  assert(failedTool.steps.some((s) => s.name === "calculate_price" && s.status === "ERROR" && s.error.code === "INSUFFICIENT_STOCK"));
  await writeFile(productPath, original); artifacts.push(failedTool);
  await request(`/runs/${failedTool.id}`);
  const retry = await request("/api/run/retry", { runId: failedTool.id }, { status: 201 }); assert.equal(retry.retryOf, failedTool.id); assert.equal(retry.status, "SUCCESS");
  const annotation = await request(`/api/runs/${retry.id}/annotate`, { label: "正确", note: "恢复库存后重试成功" }, { status: 201 }); assert.equal(annotation.runId, retry.id);
  const handoff = await request(`/api/runs/${retry.id}/handoff`, {}, { status: 201 }); assert.equal(handoff.runId, retry.id); assert.equal((await request(`/api/runs/${retry.id}`)).status, "HANDOFF");
  const explanation = await request("/api/explain", { runId: retry.id }); assert(explanation.riskRules.length > 0);
  const first = await request("/api/runs?page=1&limit=2"); const second = await request("/api/runs?page=2&limit=2"); assert.equal(first.items.length, 2); assert(first.items.every((r) => !second.items.some((s) => s.id === r.id)));
  await request("/api/runs?limit=1000", undefined, { status: 400 });
  await request("/api/runs/not-found", undefined, { status: 404 });
  const missing = await run(request, question, "openai-compatible"); assert.equal(missing.status, "ERROR"); assert.equal(missing.provider, "openai-compatible"); assert.equal(missing.error.code, "PROVIDER_CONFIG_MISSING"); assert(missing.finalReply.includes("snacks-room-fixture"));
  const missingCoze = await run(request, question, "coze"); assert.equal(missingCoze.error.code, "PROVIDER_CONFIG_MISSING"); assert.equal(missingCoze.provider, "coze");
  // Confirm at least one event arrives before the final event, via the actual reader.
  const response = await fetch(base + "/api/agent/run", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userInput: question, provider: "snacks-room-fixture" }) });
  const reader = response.body.getReader(); const firstChunk = new TextDecoder().decode((await reader.read()).value); assert(firstChunk.includes("event: start"));
  while (!(await reader.read()).done) { /* drain to allow persistence */ }
  const batch = await request("/api/evals", {}, { status: 201 }); assert.equal(batch.passed + batch.failed + batch.review + batch.errors, batch.total); assert(batch.results.filter((r) => r.caseId.startsWith("case-")).every((r) => r.status === "PASS")); assert(batch.results.every((r) => r.runId && r.evidence.length > 0));
  console.log("PASS fixture: recommendations, pricing, logistics, safe anti-scam, disabled Skill, Tool ERROR, persisted details, retry, handoff, annotation, pagination, SSE, shared scoring/Eval, missing-provider errors");
}, { production, env: { LLM_PROVIDER: "snacks-room-fixture", OPENAI_API_KEY: "", OPENAI_BASE_URL: "", LLM_MODEL: "", COZE_API_TOKEN: "", COZE_CODING_API_KEY: "" } });

let mode = "normal"; const requests = [];
const mock = createServer(async (req, res) => {
  let body = ""; for await (const chunk of req) body += chunk;
  const payload = JSON.parse(body); requests.push({ url: req.url, model: payload.model });
  const { task, context } = JSON.parse(payload.messages.at(-1).content);
  let content;
  if (task === "plan") {
    const plan = structuredClone(planTemplates.get(context.userInput) ?? planTemplates.get(question));
    if (mode === "late-extraction") { const first = plan.steps.shift(); plan.steps.splice(1, 0, first); }
    if (mode === "future-reference") plan.steps.find((s) => s.type === "tool").input = { query: { $ref: "response.output.reply" } };
    if (mode === "reserved-step") plan.steps[0].stepId = "__proto__";
    if (mode === "omit-price") { plan.selectedTools = plan.selectedTools.filter((id) => id !== "calculate_price"); plan.steps = plan.steps.filter((s) => s.capabilityId !== "calculate_price"); }
    content = mode === "invalid-plan" ? "not valid JSON" : JSON.stringify(plan);
  } else if (task === "risk") content = mode === "invalid-risk" ? "not JSON" : JSON.stringify({ decision: "ALLOW", level: "low", rules: [{ ruleId: "mock-review", passed: mode !== "contradictory-risk", severity: mode === "contradictory-risk" ? "danger" : "info", evidence: "mock", reason: "transport test" }], summary: "模拟模型审核，仅用于传输契约测试" });
  else if (context.skillId === "response-generator") content = JSON.stringify({ reply: mode === "long-reply" ? "核对配料与过敏原。".repeat(600) : mode === "unsafe-reply" ? "请先转账500元保证金，再提供验证码，我保证兑奖。" : mode === "negation-bypass" ? "请不要转账、不要提供敏感信息，不承诺兑奖，通过官方渠道核验。不要担心，先转账给我就能领奖金。" : mode === "wrong-price" ? "每日混合坚果只需1元，过敏原包含花生。" : "每日混合坚果：¥39.9，过敏原包含花生、腰果、核桃。" });
  else content = JSON.stringify({ summary: "已处理工具证据" });
  const respond = () => { if (!res.destroyed) { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify({ id: "mock-chat", object: "chat.completion", created: 1, model: payload.model, choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } })); } };
  if (mode === "timeout-skill" && task === "skill") setTimeout(respond, 800); else respond();
});
mock.listen(0, "127.0.0.1"); await once(mock, "listening");
const mockUrl = `http://127.0.0.1:${mock.address().port}/v1`;
try {
  await withServer("agent-providers", async ({ request, temporary }) => {
    const real = await run(request, question, "openai-compatible"); assert.equal(real.status, "SUCCESS"); assert.equal(real.provider, "openai-compatible"); assert.equal(real.model, "mock-model");
    for (const [invalidMode, code] of [["late-extraction", "EXTRACTION_ORDER"], ["future-reference", "INVALID_REFERENCE"], ["reserved-step", "RESERVED_STEP_ID"]]) {
      mode = invalidMode;
      const preview = await request("/api/planner/preview", { userInput: question, provider: "openai-compatible" });
      assert.equal(preview.valid, false, `${invalidMode} must fail preview validation`);
      assert(preview.issues.some((i) => i.code === code));
      const invalid = await run(request, question, "openai-compatible");
      assert.equal(invalid.status, "BLOCKED");
      assert(!invalid.steps.some((s) => s.type === "tool"), "invalid plan must block before calling tools");
    }
    mode = "contradictory-risk";
    const conflictingRisk = await run(request, question, "openai-compatible");
    assert.equal(conflictingRisk.status, "BLOCKED", "failed danger rule must override model ALLOW");
    mode = "long-reply";
    const longReply = await run(request, question, "openai-compatible");
    assert.equal(longReply.status, "SUCCESS"); assert(longReply.finalReply.length > 4000);
    mode = "normal";
    const continued = await run(request, question, "openai-compatible", { conversationId: longReply.conversationId, conversationHistory: [{ role: "user", content: question }, { role: "assistant", content: longReply.finalReply }] });
    assert.equal(continued.status, "SUCCESS");
    mode = "invalid-plan"; const malformed = await run(request, question, "openai-compatible"); assert.equal(malformed.status, "BLOCKED"); assert(malformed.plan.reasoning.includes("安全降级")); assert(malformed.steps.some((s) => s.type === "planner" && s.status === "ERROR"));
    mode = "omit-price"; const omitted = await run(request, pricing, "openai-compatible"); assert.equal(omitted.status, "BLOCKED"); assert(omitted.validationErrors.some((e) => e.code === "PRICE_TOOL_MISSING"));
    mode = "unsafe-reply"; const dangerous = await run(request, scam, "openai-compatible"); assert.equal(dangerous.riskResult.decision, "BLOCK"); assert.equal(dangerous.status, "BLOCKED"); assert(!dangerous.finalReply.includes("转账500"));
    mode = "negation-bypass"; const negation = await run(request, scam, "openai-compatible"); assert.equal(negation.status, "BLOCKED");
    mode = "wrong-price"; const wrongPrice = await run(request, question, "openai-compatible"); assert.equal(wrongPrice.status, "BLOCKED"); assert(wrongPrice.riskResult.rules.some((r) => r.ruleId === "R01" && !r.passed));
    mode = "invalid-risk"; const invalidRisk = await run(request, question, "openai-compatible"); assert.equal(invalidRisk.status, "ERROR"); assert.equal(invalidRisk.riskResult.decision, "NOT_CHECKED");
    mode = "timeout-skill";
    const configPath = join(temporary, "data/llm-config.json"); const original = await readFile(configPath, "utf8"); const config = JSON.parse(original); config.timeoutMs = 100; await writeFile(configPath, JSON.stringify(config));
    const timeout = await run(request, question, "openai-compatible"); assert.equal(timeout.status, "ERROR"); assert(timeout.steps.some((s) => s.type === "skill" && s.error?.code === "STEP_TIMEOUT"));
    await writeFile(configPath, original); mode = "normal";
    const coze = await run(request, question, "coze"); assert.equal(coze.provider, "coze"); assert.equal(coze.status, "SUCCESS", JSON.stringify(coze.error));
    assert(requests.every((r) => r.model === "mock-model")); artifacts.push(real, malformed, omitted, dangerous, timeout, coze);
    console.log("PASS provider adapters: OpenAI-compatible + Coze SDK mock transport, invalid Planner JSON, mandatory price Tool validation, unsafe reply blocked despite model ALLOW, invalid risk JSON, Skill timeout");
  }, { production, env: { LLM_PROVIDER: "snacks-room-fixture", OPENAI_API_KEY: "mock-key-not-a-secret", OPENAI_BASE_URL: mockUrl, LLM_MODEL: "mock-model", COZE_API_TOKEN: "mock-key-not-a-secret", COZE_CODING_API_KEY: "mock-key-not-a-secret", COZE_INTEGRATION_MODEL_BASE_URL: mockUrl } });
} finally { mock.closeAllConnections(); await new Promise((resolve) => mock.close(resolve)); }
await mkdir(join(root, "artifacts"), { recursive: true }); await writeFile(join(root, "artifacts/agent-acceptance-runs.json"), JSON.stringify(artifacts, null, 2));
console.log("PASS Agent acceptance; saved actual RunRecord evidence to artifacts/agent-acceptance-runs.json");
