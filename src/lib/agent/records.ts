import "server-only";
import { annotationSchema } from "@/lib/ops/contracts";
import { problemType } from "@/lib/ops/feedback";
import { randomUUID } from "node:crypto";
import { getStore } from "@/lib/store";
import { RegistryError } from "@/lib/registry/errors";
import { executeRun } from "./executor";
import { agentRequestSchema } from "./contracts";
export async function getRun(id: string) {
  const run = (await getStore().read("runs")).find((r) => r.id === id);
  if (!run) throw new RegistryError(404, "RUN_NOT_FOUND", "运行记录不存在。"); return run;
}
export async function retryRun(id: string) {
  const old = await getRun(id);
  if (old.status === "RUNNING") throw new RegistryError(409, "RUN_IN_PROGRESS", "运行尚未结束，请稍后重试。");
  return executeRun(agentRequestSchema.parse({ userInput: old.question, conversationHistory: old.conversationHistory, conversationId: old.conversationId, provider: old.provider, mandatoryCapabilities: old.mandatoryCapabilities, source: "retry" }), undefined, old.id);
}
export async function handoffRun(id: string) {
  const run = await getRun(id);
  if (run.status === "RUNNING") throw new RegistryError(409, "RUN_IN_PROGRESS", "请等待当前运行结束再接管。");
  const ticket = { id: randomUUID(), runId: id, subject: run.question, status: "open" as const, priority: run.riskResult.level === "high" ? "high" as const : "normal" as const, createdAt: new Date().toISOString() };
  const tickets = await getStore().update("tickets", (rows) => rows.some((t) => t.runId === id && t.status === "open") ? rows : [ticket, ...rows]);
  await getStore().update("runs", (rows) => rows.map((r) => r.id === id ? { ...r, status: "HANDOFF", handoffAt: r.handoffAt ?? ticket.createdAt } : r));
  return tickets.find((t) => t.runId === id && t.status === "open")!;
}
export async function annotateRun(id: string, label: string, note: string) {
  const run = await getRun(id);
  if (run.status === "RUNNING") throw new RegistryError(409, "RUN_IN_PROGRESS", "请等待运行结束后标注。 ");
  const annotation = annotationSchema.parse({ id: randomUUID(), runId: id, label, note, question: run.question, answer: run.finalReply, problemType: problemType(run), createdAt: new Date().toISOString() });
  await getStore().update("annotations", (rows) => [annotation, ...rows]); return annotation;
}
export async function explainRun(id: string) {
  const run = await getRun(id);
  return { runId: id, provider: run.provider, model: run.model, summary: `状态 ${run.status}；${run.riskResult.summary}`, reasoning: run.plan?.reasoning ?? "没有可执行计划", validationErrors: run.validationErrors, riskRules: run.riskResult.rules, failedSteps: run.steps.filter((s) => s.status === "ERROR"), score: run.scoreResult, basis: "基于已持久化的 Plan、Trace 和风险证据，不另行生成未经证实的理由。" };
}
