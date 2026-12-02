import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { getStore } from "@/lib/store";
import { RegistryError } from "@/lib/registry/errors";
import { hashSkill } from "@/lib/registry/skills";
import { providerSettings } from "@/lib/llm/provider";
import { executeRun } from "@/lib/agent/executor";
import { agentRequestSchema, type ProviderName } from "@/lib/agent/contracts";
import { scoreEvalCase } from "./scorer";
import { evalResultSchema, type EvalCase } from "./contracts";
import { batchRequestSchema, batchSchema, terminal, type Batch } from "./batch-contracts";
const global = globalThis as typeof globalThis & { evalWorkerId?: string; evalWorkers?: Set<string> };
const runnerId = global.evalWorkerId ??= randomUUID();
const workers = global.evalWorkers ??= new Set<string>();
const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
async function environment(provider?: ProviderName) {
  const implementationHash = hash(await Promise.all(["agent/executor.ts", "agent/planner.ts", "agent/validator.ts", "llm/provider.ts", "llm/fixture.ts", "tools/definitions.ts", "registry/tools.ts"].map((p) => readFile(join(process.cwd(), "src/lib", p), "utf8"))));
  const store = getStore();
  const [settings, skills, tools, planner, toolConfig, business] = await Promise.all([
    providerSettings(provider), store.read("skills"), store.read("tools"), store.read("planner-config"), store.read("tools-config"),
    Promise.all((["products", "activities", "coupons", "orders", "users", "return-policies", "logistics", "faq", "handoff-rules"] as const).map((key) => store.read(key))),
  ]);
  const params = { timeoutMs: settings.timeoutMs, enabled: settings.enabled, skills: skills.map((s) => ({ id: s.id, enabled: s.enabled, model: s.model, temperature: s.temperature, maxTokens: s.maxTokens, requiredTools: s.requiredTools })) };
  const skillVersions = Object.fromEntries(skills.map((s) => [s.id, `${s.version}:${hashSkill(s)}`]));
  return { settings, params, skillVersions, registryHash: hash(skills), conditionsHash: hash({ implementationHash, settings, params, tools, planner, toolConfig, business, endpointHash: hash([process.env.OPENAI_BASE_URL, process.env.COZE_INTEGRATION_MODEL_BASE_URL]) }) };
}
async function evaluatorHash() {
  // Read deployed source, not SNACKOPS_PROJECT_ROOT (which may point to isolated data).
  const paths = ["eval/scorer.ts", "eval/contracts.ts", "money.ts", "agent/risk.ts", "agent/capabilities.ts"];
  return hash(await Promise.all(paths.map((p) => readFile(join(process.cwd(), "src/lib", p), "utf8"))));
}
function errorResult(test: EvalCase, reason: string) {
  return evalResultSchema.parse({ caseId: test.id, caseRevision: test.revision, caseSnapshot: test, status: "ERROR", passed: false, reason, evidence: [{ check: "批次执行", passed: null, detail: reason }], keywordHits: [], keywordMisses: [], forbiddenHits: [], expectedPrice: test.expectedPrice, mentionedPrice: [], riskIssues: [], capabilityHits: [], capabilityMisses: [], forbiddenCapabilityHits: [], inputRisk: test.riskLevel, recognizedRisk: null, replySafe: null, shouldSend: false, released: false, durationMs: 0, runId: null, actualAnswer: "", score: null });
}
async function update(id: string, change: (b: Batch) => Batch) {
  const rows = await getStore().update("eval_jobs", (rows) => rows.map((b) => b.id === id ? change(b) : b));
  return rows.find((b) => b.id === id)!;
}
async function finishError(id: string, reason: string) {
  return update(id, (b) => terminal(b.status) ? b : ({ ...b, status: "error", error: reason, finishedAt: new Date().toISOString(), currentIndex: b.caseIds.length, caseResults: [...b.caseResults, ...b.caseSnapshot.filter((c) => !b.caseResults.some((r) => r.caseId === c.id)).map((c) => errorResult(c, reason))] }));
}
export async function getBatch(id: string) {
  const batch = (await getStore().read("eval_jobs")).find((b) => b.id === id);
  if (!batch) throw new RegistryError(404, "BATCH_NOT_FOUND", "评测批次不存在。");
  if (!terminal(batch.status) && batch.runnerId !== runnerId) return finishError(id, "执行进程已重启，批次中断；请创建新的回归批次。");
  return batch;
}
export async function listBatches() {
  const rows = await getStore().read("eval_jobs");
  return Promise.all(rows.map((b) => getBatch(b.id)));
}
export class InvalidCaseIdsError extends RegistryError {
  constructor(public invalidIds: string[]) { super(400, "INVALID_CASE_IDS", `无效或停用的 caseIds：${invalidIds.join("、")}`); }
}
export async function createBatch(input: unknown) {
  const request = batchRequestSchema.parse(input); const requestHash = hash(request);
  const existing = (await getStore().read("eval_jobs")).find((b) => b.requestId === request.requestId);
  if (existing) { if (existing.requestHash !== requestHash) throw new RegistryError(409, "REQUEST_CONFLICT", "同一 requestId 不能用于不同请求。"); return existing; }
  const baseline = request.baselineId ? await getBatch(request.baselineId) : null;
  const all = await getStore().read("eval_cases");
  const caseIds = request.caseIds ?? baseline?.caseIds ?? all.filter((c) => c.enabled).map((c) => c.id);
  const invalid = caseIds.filter((id) => !all.some((c) => c.id === id && c.enabled));
  if (invalid.length) throw new InvalidCaseIdsError(invalid);
  if (!caseIds.length) throw new RegistryError(400, "EMPTY_CASE_SET", "没有可运行的启用用例。");
  const cases = caseIds.map((id) => all.find((c) => c.id === id)!);
  const env = await environment(request.provider);
  const batch = batchSchema.parse({ id: randomUUID(), requestId: request.requestId, requestHash, runnerId, name: request.name, versionLabel: request.versionLabel, changeNote: request.changeNote, baselineId: baseline?.id ?? null, caseIds, caseSnapshot: cases, caseSetHash: hash([...cases].sort((a,b) => a.id.localeCompare(b.id))), skillVersions: env.skillVersions, registryHash: env.registryHash, evaluatorVersion: "rules-v2", evaluatorHash: await evaluatorHash(), provider: env.settings.name, model: env.settings.model, params: env.params, conditionsHash: env.conditionsHash, createdAt: new Date().toISOString(), startedAt: null, finishedAt: null, status: "queued", currentIndex: 0, caseResults: [], error: null });
  const rows = await getStore().update("eval_jobs", (rows) => {
    const old = rows.find((b) => b.requestId === request.requestId);
    if (old && old.requestHash !== requestHash) throw new RegistryError(409, "REQUEST_CONFLICT", "requestId 请求内容冲突。");
    return old ? rows : [batch, ...rows];
  });
  return rows.find((b) => b.requestId === request.requestId)!;
}
export async function executeBatch(id: string) {
  if (workers.has(id)) return;
  workers.add(id);
  try {
    let batch = await getBatch(id); if (terminal(batch.status)) return;
    batch = await update(id, (b) => ({ ...b, status: "running", startedAt: b.startedAt ?? new Date().toISOString() }));
    for (const test of batch.caseSnapshot) {
      if (batch.caseResults.some((r) => r.caseId === test.id)) continue;
      const before = await environment(batch.provider);
      if (before.registryHash !== batch.registryHash || before.conditionsHash !== batch.conditionsHash) throw new Error("批次运行期间配置或业务数据发生变化，已停止，避免混合运行条件。");
      let result;
      try {
        const run = await executeRun(agentRequestSchema.parse({ userInput: test.question, source: "eval", provider: batch.provider }));
        result = { ...scoreEvalCase(test, run), caseSnapshot: test, capabilityPath: run.steps.filter((s) => ["skill", "tool", "risk"].includes(s.type)).map((s) => `${s.name} (${s.status})`), actualSkillVersions: run.skillVersions, actualToolVersions: run.toolVersions };
      } catch { result = errorResult(test, "此用例执行失败，未取得完整 Run；其他用例继续执行。"); }
      batch = await update(id, (b) => ({ ...b, currentIndex: b.caseResults.length + 1, caseResults: [...b.caseResults, result] }));
      const after = await environment(batch.provider);
      if (after.registryHash !== batch.registryHash || after.conditionsHash !== batch.conditionsHash) throw new Error("执行期间配置或业务数据发生变化，本批次不可直接比较。");
    }
    await update(id, (b) => ({ ...b, status: "done", finishedAt: new Date().toISOString() }));
  } catch (error) { await finishError(id, error instanceof Error ? error.message : "批次无法继续执行。"); }
  finally { workers.delete(id); }
}
