import "server-only";
import { randomUUID } from "node:crypto";
import { getStore } from "@/lib/store";
import { listSkills } from "@/lib/registry/skills";
import { listTools } from "@/lib/registry/tools";
import { RegistryError } from "@/lib/registry/errors";
import { getRun } from "@/lib/agent/records";
import { capabilitySchema, type RunRecord } from "@/lib/agent/contracts";
import { evalCaseInputSchema, evalCasePatchSchema, evalCaseSchema, type EvalCase } from "./contracts";
import { scoreEvalCase, summarizeResults } from "./scorer";
export async function evalState(enabledOnly = false) {
  const [cases, batches, skills, tools] = await Promise.all([getStore().read("eval_cases"), getStore().read("eval_batches"), listSkills(), listTools()]);
  return { cases: cases.filter((c) => !enabledOnly || c.enabled), batches, skills, tools };
}
async function validateCapabilities(value: { requiredCapabilities: string[]; forbiddenCapabilities: string[] }) {
  const [skills, tools] = await Promise.all([listSkills(), listTools()]);
  const ids = new Set<string>([...capabilitySchema.options, ...skills.map((s) => s.id), ...tools.map((t) => t.id)]);
  if ([...value.requiredCapabilities, ...value.forbiddenCapabilities].some((id) => !ids.has(id))) throw new RegistryError(400, "UNKNOWN_CAPABILITY", "能力 ID 未注册，请选择已有 Skill、Tool 或语义能力。");
}
export async function getEvalCase(id: string, enabledOnly = false, revision?: number) {
  const test = (await getStore().read("eval_cases")).find((c) => c.id === id);
  if (!test) throw new RegistryError(404, "CASE_NOT_FOUND", "评测用例不存在。");
  if (enabledOnly && !test.enabled) throw new RegistryError(409, "CASE_DISABLED", "评测用例已停用。");
  if (revision !== undefined && test.revision !== revision) throw new RegistryError(409, "CASE_CONFLICT", "用例已被修改，请刷新后重新运行或保存。");
  return test;
}
export async function createEvalCase(input: unknown) {
  const values = evalCaseInputSchema.parse(input); await validateCapabilities(values);
  if (values.sourceRunId) {
    const run = await getRun(values.sourceRunId);
    if (run.question !== values.question) throw new RegistryError(400, "SOURCE_QUESTION_MISMATCH", "来源 Run 的问题与用例不一致；修改问题时请清除 sourceRunId。");
  }
  const row = evalCaseSchema.parse({ ...values, id: randomUUID(), createdAt: new Date().toISOString() });
  await getStore().update("eval_cases", (rows) => [row, ...rows]); return row;
}
export async function editEvalCase(id: string, input: unknown) {
  const { expectedRevision, ...patch } = evalCasePatchSchema.parse(input);
  const current = await getEvalCase(id, false, expectedRevision);
  const values = evalCaseInputSchema.parse(Object.fromEntries(Object.keys(evalCaseInputSchema.shape).map((key) => [key, key in patch ? patch[key as keyof typeof patch] : current[key as keyof EvalCase]])));
  await validateCapabilities(values);
  if (values.sourceRunId && (await getRun(values.sourceRunId)).question !== values.question) throw new RegistryError(400, "SOURCE_QUESTION_MISMATCH", "修改来源问题时请清除 sourceRunId。");
  const rows = await getStore().update("eval_cases", (rows) => {
    const old = rows.find((r) => r.id === id);
    if (!old) throw new RegistryError(404, "CASE_NOT_FOUND", "用例已删除。");
    if (old.revision !== expectedRevision) throw new RegistryError(409, "CASE_CONFLICT", "用例已被修改，请刷新后重试。");
    return rows.map((r) => r.id === id ? evalCaseSchema.parse({ ...r, ...values, revision: r.revision + 1, updatedAt: new Date().toISOString() }) : r);
  }); return rows.find((r) => r.id === id)!;
}
export async function deleteEvalCase(id: string, revision: number) {
  await getStore().update("eval_cases", (rows) => {
    const old = rows.find((r) => r.id === id);
    if (!old) throw new RegistryError(404, "CASE_NOT_FOUND", "用例不存在。");
    if (old.revision !== revision) throw new RegistryError(409, "CASE_CONFLICT", "用例已修改，请刷新后删除。");
    return rows.filter((r) => r.id !== id);
  }); return { deleted: true, id };
}
export async function recordEvaluation(test: EvalCase, run: RunRecord) {
  const result = { ...scoreEvalCase(test, run), caseSnapshot: test };
  const batch = { id: randomUUID(), name: `单条：${test.name}`, createdAt: new Date().toISOString(), ...summarizeResults([result]), results: [result], mode: run.provider };
  await getStore().update("eval_batches", (rows) => [batch, ...rows]);
  return { result, batchId: batch.id };
}
export async function rescoreRun(caseId: string, runId: string, revision: number) {
  const [test, run] = await Promise.all([getEvalCase(caseId, true, revision), getRun(runId)]);
  if (test.question !== run.question) throw new RegistryError(400, "QUESTION_MISMATCH", "不能使用不同问题的 Run 给此用例评分。");
  if (run.status === "RUNNING") throw new RegistryError(409, "RUN_IN_PROGRESS", "运行未完成，暂不能评分。");
  return recordEvaluation(test, run);
}
