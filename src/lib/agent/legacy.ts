import { z } from "zod";
import type { RunRecord } from "./contracts";
const legacy = z.object({ id: z.string(), input: z.string(), answer: z.string(), intent: z.string(), status: z.enum(["success", "handoff"]), mode: z.literal("local-rules"), skillId: z.string(), toolIds: z.array(z.string()), steps: z.array(z.object({ name: z.string(), kind: z.enum(["planner", "skill", "tool", "answer"]), status: z.enum(["success", "skipped"]), detail: z.string() })), durationMs: z.number(), createdAt: z.iso.datetime() });
export const legacyRunSchema = legacy.transform((old): RunRecord => ({
  id: old.id, question: old.input, source: "legacy", conversationId: `legacy-${old.id}`, conversationHistory: [], createdAt: old.createdAt,
  status: old.status === "handoff" ? "HANDOFF" : "DEGRADED", finalReply: old.answer, plan: null,
  steps: old.steps.map((s, i) => ({ stepId: `legacy-${i}`, type: s.kind === "answer" ? "skill" : s.kind, name: s.name, input: null, output: s.detail, durationMs: 0, status: s.status === "success" ? "SUCCESS" : "SKIPPED", error: null, startedAt: old.createdAt })),
  riskResult: { decision: "NOT_CHECKED", level: "medium", rules: [], summary: "旧版本记录没有执行新风险检查，保留原文供追溯，不计为新链路成功。" },
  durationMs: old.durationMs, error: null, provider: "snacks-room-fixture", model: "legacy-local-rules", skillVersions: { [old.skillId]: "legacy" }, toolVersions: Object.fromEntries(old.toolIds.map((id) => [id, "legacy"])), validationErrors: [], mandatoryCapabilities: [], scoreResult: null, retryOf: null, handoffAt: null,
}));
