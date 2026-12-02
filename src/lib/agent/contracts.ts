import { z } from "zod";
export const providerNameSchema = z.enum(["coze", "openai-compatible", "snacks-room-fixture"]);
export const capabilitySchema = z.enum(["products", "pricing", "orders", "logistics", "after-sales", "faq", "handoff", "risk"]);
export const errorSchema = z.object({ code: z.string(), message: z.string(), retryable: z.boolean(), details: z.array(z.string()).optional() });
// Assistant history must accept the same bounded reply length as generation.
export const replySchema = z.string().trim().min(1).max(20000);
export const historySchema = z.array(z.discriminatedUnion("role", [
  z.object({ role: z.literal("user"), content: z.string().min(1).max(4000) }),
  z.object({ role: z.literal("assistant"), content: replySchema }),
])).max(20);
export const agentRequestSchema = z.strictObject({
  userInput: z.string().trim().min(2).max(2000), conversationHistory: historySchema.default([]),
  conversationId: z.string().min(1).max(100).optional(), source: z.enum(["workspace", "demo", "api", "eval", "retry"]).default("api"),
  evalCaseId: z.string().min(1).max(100).optional(), evalCaseRevision: z.number().int().nonnegative().optional(),
  provider: providerNameSchema.optional(), mandatoryCapabilities: z.array(capabilitySchema).default([]),
});
export const planStepSchema = z.object({ stepId: z.string().regex(/^[a-zA-Z0-9_-]{1,60}$/), type: z.enum(["skill", "tool"]), capabilityId: z.string().min(1), ownerSkill: z.string().optional(), input: z.record(z.string(), z.unknown()).default({}) });
export const planSchema = z.object({
  selectedSkills: z.array(z.string()).max(25), selectedTools: z.array(z.string()).max(20), reasoning: z.string().min(1).max(3000),
  mandatoryCapabilities: z.array(capabilitySchema), risk: z.object({ level: z.enum(["low", "medium", "high"]), reasons: z.array(z.string()) }),
  disposition: z.enum(["execute", "clarify", "handoff"]), steps: z.array(planStepSchema).max(32),
});
export const validationIssueSchema = z.object({ code: z.string(), message: z.string(), severity: z.enum(["error", "warning"]), stepId: z.string().optional() });
export const traceStepSchema = z.object({ stepId: z.string(), type: z.enum(["provider", "planner", "validation", "skill", "tool", "risk", "score"]), name: z.string(), input: z.unknown(), output: z.unknown(), durationMs: z.number().nonnegative(), status: z.enum(["RUNNING", "SUCCESS", "ERROR", "SKIPPED"]), error: errorSchema.nullable(), startedAt: z.iso.datetime() });
export const riskRuleSchema = z.object({ ruleId: z.string(), passed: z.boolean(), severity: z.enum(["info", "warning", "danger"]), evidence: z.string(), reason: z.string() });
export const riskResultSchema = z.object({ decision: z.enum(["ALLOW", "BLOCK", "NOT_CHECKED"]), level: z.enum(["low", "medium", "high"]), rules: z.array(riskRuleSchema), summary: z.string() });
export const scoreSchema = z.object({ score: z.number().min(0).max(100), checks: z.array(z.object({ name: z.string(), passed: z.boolean(), reason: z.string() })), report: z.string() });
export const runRecordSchema = z.object({
  id: z.string(), question: z.string(), source: z.string(), conversationId: z.string(), conversationHistory: historySchema,
  createdAt: z.iso.datetime(), status: z.enum(["RUNNING", "SUCCESS", "ERROR", "BLOCKED", "HANDOFF", "DEGRADED"]),
  finalReply: z.string(), plan: planSchema.nullable(), steps: z.array(traceStepSchema), riskResult: riskResultSchema,
  durationMs: z.number().nonnegative(), error: errorSchema.nullable(), provider: providerNameSchema, model: z.string(),
  skillVersions: z.record(z.string(), z.string()), toolVersions: z.record(z.string(), z.string()),
  validationErrors: z.array(validationIssueSchema), mandatoryCapabilities: z.array(capabilitySchema),
  scoreResult: scoreSchema.nullable(), retryOf: z.string().nullable(), handoffAt: z.iso.datetime().nullable(),
});
export const llmConfigSchema = z.object({ provider: providerNameSchema, model: z.string().trim().max(100), temperature: z.number().min(0).max(2), enabled: z.boolean(), managed: z.boolean().default(false), revision: z.number().int().nonnegative().default(0), models: z.array(z.object({ provider: providerNameSchema, id: z.string().trim().min(1).max(100) })).max(50).default([]), timeoutMs: z.number().int().min(100).max(120000).default(30000) });
export type ProviderName = z.infer<typeof providerNameSchema>;
export type Capability = z.infer<typeof capabilitySchema>;
export type AgentRequest = z.infer<typeof agentRequestSchema>;
export type Plan = z.infer<typeof planSchema>;
export type PlanStep = z.infer<typeof planStepSchema>;
export type RunRecord = z.infer<typeof runRecordSchema>;
export type TraceStep = z.infer<typeof traceStepSchema>;
export type RiskResult = z.infer<typeof riskResultSchema>;
export type ValidationIssue = z.infer<typeof validationIssueSchema>;
export type AgentErrorData = z.infer<typeof errorSchema>;
export type AgentEvent = { type: "start" | "step" | "plan" | "reply" | "error" | "done"; data: unknown };
