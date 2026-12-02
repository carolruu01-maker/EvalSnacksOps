import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { withServer } from "./test-server.mjs";
function events(text) { return text.trim().split("\n\n").map((frame) => ({ type: frame.split("\n").find((s) => s.startsWith("event: ")).slice(7), data: JSON.parse(frame.split("\n").find((s) => s.startsWith("data: ")).slice(6)) })); }
await withServer("eval", async ({ request, base, temporary }) => {
  await request("/evals"); await request("/eval");
  const initial = await request("/api/eval"); assert(initial.cases.length >= 9); assert(initial.skills.length); assert(initial.tools.length);
  const created = await request("/api/eval/cases", { name: "验收关键词组", question: "推荐一款原味坚果", category: "接口验收", expectedKeywords: [["坚果", "薯片"], "过敏原"], requiredCapabilities: ["query_products", "risk-check"] }, { status: 201 });
  assert((await request("/api/eval")).cases.some((c) => c.id === created.id));
  const stream = events(await request("/api/agent/run", { userInput: created.question, evalCaseId: created.id, evalCaseRevision: created.revision, provider: "snacks-room-fixture" }));
  assert.equal(stream[0].type, "start"); assert.equal(stream.at(-1).type, "done");
  const run = stream.at(-1).data; const assessment = stream.find((e) => e.type === "evaluation").data.result;
  assert.equal(assessment.status, "PASS"); assert.equal(assessment.runId, run.id); assert.equal(assessment.actualAnswer, run.finalReply); assert.equal(assessment.caseSnapshot.id, created.id);
  const persisted = await request(`/api/runs/${run.id}`); assert.deepEqual(persisted.steps, run.steps); assert(run.steps.some((s) => s.name === "query_products" && s.status === "SUCCESS"));
  let edited = await request(`/api/eval/cases/${created.id}`, { expectedRevision: created.revision, expectedKeywords: ["绝不会存在于回复的关键词"] }, { method: "PATCH" });
  assert.deepEqual(edited.requiredCapabilities, created.requiredCapabilities); assert.equal(edited.category, created.category);
  const rescored = await request("/api/eval/score", { caseId: created.id, runId: run.id, expectedRevision: edited.revision });
  assert.equal(rescored.result.status, "FAIL"); assert(rescored.result.keywordMisses.includes("绝不会存在于回复的关键词"));
  await request(`/api/eval/cases/${created.id}`, { expectedRevision: 0, enabled: false }, { method: "PATCH", status: 409 });
  edited = await request(`/api/eval/cases/${created.id}`, { expectedRevision: edited.revision, enabled: false }, { method: "PATCH" });
  assert.deepEqual(edited.expectedKeywords, ["绝不会存在于回复的关键词"]); assert.equal(edited.category, created.category);
  assert(!(await request("/api/eval")).cases.some((c) => c.id === created.id));
  assert((await request("/api/eval?enabled=all")).cases.some((c) => c.id === created.id && !c.enabled));
  await request("/api/agent/run", { userInput: created.question, evalCaseId: created.id }, { status: 409 });
  await request(`/api/eval/cases/${created.id}`, { expectedRevision: edited.revision }, { method: "DELETE" });
  assert(!(await request("/api/eval?enabled=all")).cases.some((c) => c.id === created.id));
  assert((await request("/api/eval")).batches.some((b) => b.results.some((r) => r.caseSnapshot?.id === created.id)));
  const review = await request("/api/eval/cases", { name: "Judge 未接通", question: run.question, expectedKeywords: ["坚果"], llmJudgePrompt: "评判语气" }, { status: 201 });
  const reviewResult = await request("/api/eval/score", { caseId: review.id, runId: run.id, expectedRevision: review.revision }); assert.equal(reviewResult.result.status, "REVIEW");
  const failedStream = events(await request("/api/agent/run", { userInput: review.question, evalCaseId: review.id, evalCaseRevision: review.revision, provider: "openai-compatible" }));
  const failure = failedStream.find((e) => e.type === "evaluation").data.result; assert.equal(failure.status, "ERROR"); assert.equal(failure.score, null); assert(failure.runId);
  const batch = (await request("/api/eval")).batches.find((b) => b.results.some((r) => r.runId === failure.runId)); assert.equal(batch.errors, 1); assert.equal(batch.failed, 0);
  await request("/api/eval/cases", { name: "无效字段", question: "推荐坚果", requiredCapabilities: ["missing-tool"] }, { status: 400 });
  await request("/api/eval/cases", { name: "冲突字段", question: "推荐坚果", requiredCapabilities: ["risk"], forbiddenCapabilities: ["risk"] }, { status: 400 });
  const source = await request("/api/eval/cases", { name: "从 Run 转入", question: run.question, sourceRunId: run.id, expectedKeywords: ["坚果"] }, { status: 201 }); assert.equal(source.sourceRunId, run.id);
  await request("/api/agent/run", { userInput: source.question, evalCaseId: source.id, mandatoryCapabilities: ["pricing"] }, { status: 400 });
  // Freeze case rules before executing, even if an edit happens while steps stream.
  const response = await fetch(base + "/api/agent/run", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userInput: source.question, evalCaseId: source.id, evalCaseRevision: source.revision, provider: "snacks-room-fixture" }) });
  const reader = response.body.getReader(); const decoder = new TextDecoder(); let text = decoder.decode((await reader.read()).value);
  await request(`/api/eval/cases/${source.id}`, { expectedRevision: source.revision, expectedKeywords: ["并发新规则不应影响旧运行"] }, { method: "PATCH" });
  while (true) { const chunk = await reader.read(); if (chunk.done) break; text += decoder.decode(chunk.value, { stream: true }); }
  const frozen = events(text).find((e) => e.type === "evaluation").data.result; assert.deepEqual(frozen.caseSnapshot.expectedKeywords, ["坚果"]); assert.equal(frozen.caseRevision, source.revision); assert.equal(frozen.status, "PASS");
  // A scoring persistence error must still return the real completed Run, not fake a lost run.
  const path = join(temporary, "data/eval_batches.json"); const original = await readFile(path, "utf8"); await writeFile(path, "invalid-json");
  const saveError = events(await request("/api/agent/run", { userInput: review.question, evalCaseId: review.id, provider: "snacks-room-fixture" }));
  assert(saveError.some((e) => e.type === "error" && e.data.code === "EVAL_SAVE_FAILED")); assert(saveError.at(-1).data.id); assert.equal(saveError.at(-1).data.status, "SUCCESS");
  await writeFile(path, original);
  console.log("PASS Eval CRUD/filter/copy-ready data, score-rule changes, true SSE Run/Trace, frozen cases, ERROR/REVIEW, no injected expectations, persistent evidence and scoring-save recovery");
}, { production: true, env: { LLM_PROVIDER: "snacks-room-fixture", OPENAI_API_KEY: "", OPENAI_BASE_URL: "", LLM_MODEL: "", COZE_API_TOKEN: "", COZE_CODING_API_KEY: "" } });
