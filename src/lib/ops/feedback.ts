import "server-only";
import { evalCaseSchema } from "@/lib/eval/contracts";
import { randomUUID } from "node:crypto";
import { getStore } from "@/lib/store";
import { RegistryError } from "@/lib/registry/errors";
import type { RunRecord } from "@/lib/agent/contracts";
import { annotationInput, annotationSchema, annotationUpdate, evalPromotionInput, ratingInput, ratingSchema } from "./contracts";
export function problemType(run: RunRecord) {
  const c = run.mandatoryCapabilities;
  return c.includes("after-sales") ? "售后" : c.includes("logistics") || c.includes("orders") ? "订单物流" : c.includes("pricing") ? "价格优惠" : run.riskResult.level === "high" ? "安全风险" : c.includes("products") ? "商品推荐" : "其他";
}
export async function runSnapshot(id: string) {
  const run = (await getStore().read("runs")).find((r) => r.id === id);
  if (!run) throw new RegistryError(404, "RUN_NOT_FOUND", "运行记录不存在。");
  if (run.status === "RUNNING") throw new RegistryError(409, "RUN_IN_PROGRESS", "请等待运行结束后评价或标注。");
  return { question: run.question, answer: run.finalReply, problemType: problemType(run) };
}
export async function createRating(input: unknown) {
  const value = ratingInput.parse(input);
  const rating = ratingSchema.parse({ ...value, ...await runSnapshot(value.runId), id: randomUUID(), createdAt: new Date().toISOString() });
  await getStore().update("ratings", (rows) => [rating, ...rows]);
  return rating;
}
export async function createAnnotation(input: unknown) {
  const value = annotationInput.parse(input);
  const row = annotationSchema.parse({ ...value, ...await runSnapshot(value.runId), id: randomUUID(), createdAt: new Date().toISOString() });
  await getStore().update("annotations", (rows) => [row, ...rows]); return row;
}
export async function updateAnnotation(id: string, input: unknown) {
  const value = annotationUpdate.parse(input);
  const rows = await getStore().update("annotations", (rows) => {
    const old = rows.find((r) => r.id === id);
    if (!old) throw new RegistryError(404, "ANNOTATION_NOT_FOUND", "标注不存在。");
    if (old.revision !== value.expectedRevision) throw new RegistryError(409, "ANNOTATION_CONFLICT", "标注已修改，请刷新后重试。");
    return rows.map((r) => r.id === id ? { ...r, status: value.status, reviews: [...r.reviews, { status: value.status, reviewer: value.reviewer, note: value.note, at: new Date().toISOString() }], updatedAt: new Date().toISOString(), revision: r.revision + 1 } : r);
  }); return rows.find((r) => r.id === id)!;
}
export async function promoteAnnotation(input: unknown) {
  const value = evalPromotionInput.parse(input);
  const annotation = (await getStore().read("annotations")).find((a) => a.id === value.annotationId);
  if (!annotation) throw new RegistryError(404, "ANNOTATION_NOT_FOUND", "标注不存在。");
  if (annotation.status !== "accepted") throw new RegistryError(409, "ANNOTATION_NOT_ACCEPTED", "请先审核接受标注，再加入评测集。");
  const question = annotation.question || (await runSnapshot(annotation.runId)).question;
  const row = evalCaseSchema.parse({ id: randomUUID(), name: `运营标注：${annotation.label}`, question, expectedIntent: value.expectedIntent, expectedKeywords: value.expectedKeywords, sourceAnnotationId: annotation.id, sourceRunId: annotation.runId, createdAt: new Date().toISOString() });
  const rows = await getStore().update("eval_cases", (rows) => rows.some((r) => r.sourceAnnotationId === annotation.id) ? rows : [row, ...rows]);
  return rows.find((r) => r.sourceAnnotationId === annotation.id)!;
}
export function filterFeedback<T extends { createdAt: string; problemType: string; score?: number; scores?: { overall: number } | null }>(rows: T[], request: Request) {
  const params = new URL(request.url).searchParams;
  const from = params.get("from"), to = params.get("to"), score = params.get("score"), type = params.get("problemType");
  if ((from && !Number.isFinite(Date.parse(from))) || (to && !Number.isFinite(Date.parse(to))) || (score && !/^[1-5]$/.test(score))) throw new RegistryError(400, "INVALID_FILTER", "时间或评分筛选格式不正确。");
  return rows.filter((r) => (!from || Date.parse(r.createdAt) >= Date.parse(from)) && (!to || Date.parse(r.createdAt) <= Date.parse(to)) && (!score || (r.score ?? r.scores?.overall) === Number(score)) && (!type || r.problemType === type));
}
