import { z } from "zod";
import { evalCaseSchema, evalResultSchema } from "./contracts";
import { summarizeResults } from "./scorer";
import { providerNameSchema } from "@/lib/agent/contracts";
export const batchRequestSchema = z.object({
  name: z.string().trim().min(1).max(100).default("客服批量回归"), versionLabel: z.string().trim().min(1).max(100).default("未命名版本"), changeNote: z.string().max(2000).default(""),
  caseIds: z.array(z.string().min(1)).min(1).max(200).refine((ids) => new Set(ids).size === ids.length, "用例 ID 不能重复").optional(),
  baselineId: z.string().optional(), provider: providerNameSchema.optional(), requestId: z.string().uuid().default(() => globalThis.crypto.randomUUID()),
}).strict();
export const batchSchema = z.object({
  id: z.string(), requestId: z.string(), requestHash: z.string(), runnerId: z.string(), name: z.string(), versionLabel: z.string(), changeNote: z.string(), baselineId: z.string().nullable(),
  caseIds: z.array(z.string()), caseSnapshot: z.array(evalCaseSchema), caseSetHash: z.string(),
  skillVersions: z.record(z.string(), z.string()), registryHash: z.string(), evaluatorVersion: z.string(), evaluatorHash: z.string(),
  provider: providerNameSchema, model: z.string(), params: z.record(z.string(), z.unknown()), conditionsHash: z.string(),
  createdAt: z.iso.datetime(), startedAt: z.iso.datetime().nullable(), finishedAt: z.iso.datetime().nullable(),
  status: z.enum(["queued", "running", "done", "error", "cancelled"]), currentIndex: z.number().int().nonnegative(),
  caseResults: z.array(evalResultSchema.extend({ capabilityPath: z.array(z.string()).optional(), actualSkillVersions: z.record(z.string(), z.string()).optional(), actualToolVersions: z.record(z.string(), z.string()).optional() })), error: z.string().nullable(),
}).transform((b) => ({ ...b, ...summarizeResults(b.caseResults), plannedTotal: b.caseIds.length }));
export type Batch = z.infer<typeof batchSchema>;
export const terminal = (status: Batch["status"]) => ["done", "error", "cancelled"].includes(status);
export function compareBatches(a: Batch, b: Batch) {
  const reasons: string[] = [];
  for (const [name, batch] of [["基线", a], ["回归", b]] as const) {
    const ids = batch.caseResults.map((r) => r.caseId);
    if (!batch.caseIds.length || new Set(ids).size !== ids.length || JSON.stringify([...ids].sort()) !== JSON.stringify([...batch.caseIds].sort()) || batch.caseResults.some((r) => !r.caseSnapshot || !batch.caseSnapshot.some((c) => c.id === r.caseId && JSON.stringify(c) === JSON.stringify(r.caseSnapshot)))) reasons.push(`${name}结果不完整或与用例快照不一致`);
  }
  if (a.status !== "done" || b.status !== "done") reasons.push("批次尚未成功结束");
  if (JSON.stringify([...a.caseIds].sort()) !== JSON.stringify([...b.caseIds].sort())) reasons.push("caseIds 不一致");
  if (a.caseSetHash !== b.caseSetHash) reasons.push("用例快照不一致");
  if (JSON.stringify([...a.caseSnapshot].sort((x,y) => x.id.localeCompare(y.id))) !== JSON.stringify([...b.caseSnapshot].sort((x,y) => x.id.localeCompare(y.id))) && !reasons.includes("用例快照不一致")) reasons.push("用例快照不一致");
  if (a.provider !== b.provider || a.model !== b.model || JSON.stringify(a.params) !== JSON.stringify(b.params)) reasons.push("Provider、模型或参数不一致");
  if (a.evaluatorHash !== b.evaluatorHash) reasons.push("评分器不一致");
  if (a.conditionsHash !== b.conditionsHash) reasons.push("Provider、模型、参数、工具、Planner 或业务数据不一致");
  const changes = b.caseResults.map((r) => {
    const old = a.caseResults.find((p) => p.caseId === r.caseId);
    const label = !old ? "新增用例" : old.status === "FAIL" && r.status === "PASS" ? "已修复" : old.status !== "FAIL" && r.status === "FAIL" ? "新增失败" : old.status === r.status && old.actualAnswer !== r.actualAnswer ? "状态不变但回复改变" : old.status === r.status ? "状态不变" : "状态变化";
    return { caseId: r.caseId, name: r.caseSnapshot?.name ?? r.caseId, before: old?.status ?? null, after: r.status, label: reasons.length ? "观察差异（不可直接比较）" : label };
  });
  const metrics = (batch: Batch) => { const n = summarizeResults(batch.caseResults); return { ...n, passRate: n.passed + n.failed ? n.passed / (n.passed + n.failed) : null, averageMs: batch.caseResults.length ? batch.caseResults.reduce((sum, r) => sum + r.durationMs, 0) / batch.caseResults.length : 0 }; };
  const before = metrics(a), after = metrics(b);
  return { comparable: !reasons.length, reasons, before, after, averageMsChange: after.averageMs - before.averageMs, changes, conditions: { provider: a.provider === b.provider, model: a.model === b.model, params: JSON.stringify(a.params) === JSON.stringify(b.params), evaluator: a.evaluatorHash === b.evaluatorHash, skills: JSON.stringify(a.skillVersions) === JSON.stringify(b.skillVersions) } };
}
