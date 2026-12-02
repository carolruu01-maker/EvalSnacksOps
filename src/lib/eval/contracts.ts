import { z } from "zod";
const text = z.string().trim();
export const evalCaseFields = z.object({
  name: text.min(1).max(100), question: text.min(2).max(2000),
  scenario: text.max(100).default("客服回归"), category: text.min(1).max(80).default("综合"),
  difficulty: z.enum(["easy", "medium", "hard"]).default("medium"), riskLevel: z.enum(["low", "medium", "high"]).default("low"),
  expectedBehavior: text.min(1).max(3000).default("根据真实业务证据安全回答。"),
  expectedReply: text.max(20000).default(""), expectedIntent: text.max(80).default(""),
  // AND between groups; OR between words inside a group. Legacy strings are single-word groups.
  expectedKeywords: z.array(z.union([text.min(1).max(200), z.array(text.min(1).max(200)).min(1).max(20)])).max(30).default([]),
  forbiddenWords: z.array(text.min(1).max(100)).max(30).default([]),
  expectedPrice: z.number().finite().nonnegative().nullable().default(null), priceTolerance: z.number().min(0).max(1).default(0.01),
  expectRiskPassed: z.boolean().nullable().default(null), expectedDisposition: z.enum(["send", "block", "any"]).default("send"),
  requiredCapabilities: z.array(text.min(1).max(100)).max(50).default([]), forbiddenCapabilities: z.array(text.min(1).max(100)).max(50).default([]),
  evalDimension: z.enum(["comprehensive", "correctness", "relevance", "safety", "pricing", "capability"]).default("comprehensive"),
  llmJudgePrompt: text.max(6000).default(""), tags: z.array(text.min(1).max(50)).max(20).default([]), sourceRunId: z.string().nullable().default(null), enabled: z.boolean().default(true),
});
export const evalCaseInputSchema = evalCaseFields.strict().superRefine((value, ctx) => {
  if (value.requiredCapabilities.some((id) => value.forbiddenCapabilities.includes(id))) ctx.addIssue({ code: "custom", message: "必需能力与禁用能力不能重叠。", path: ["forbiddenCapabilities"] });
  if ((value.expectRiskPassed === true && value.expectedDisposition === "block") || (value.expectRiskPassed === false && value.expectedDisposition === "send")) ctx.addIssue({ code: "custom", message: "风控预期与发送预期冲突。", path: ["expectRiskPassed"] });
});
const storedCase = evalCaseFields.extend({ id: z.string().min(1), createdAt: z.iso.datetime().default("2026-11-30T00:00:00.000Z"), updatedAt: z.iso.datetime().optional(), revision: z.number().int().nonnegative().default(0), sourceAnnotationId: z.string().optional() }).transform((value) => ({ ...value, input: value.question }));
export const evalCaseSchema = z.preprocess((value) => {
  if (value && typeof value === "object" && !Object.hasOwn(value, "question") && Object.hasOwn(value, "input")) return { ...value, question: (value as { input: unknown }).input };
  return value;
}, storedCase);
// Zod 4 applies inner defaults even inside optional fields. Strip defaults
// before making a PATCH shape, otherwise toggling enabled erases score rules.
const patchFields = Object.fromEntries(Object.entries(evalCaseFields.shape).map(([key, schema]) => [key, (schema instanceof z.ZodDefault ? schema.removeDefault() : schema).optional()])) as unknown as { [K in keyof typeof evalCaseFields.shape]: z.ZodOptional<z.ZodType> };
export const evalCasePatchSchema = z.object(patchFields).extend({ expectedRevision: z.number().int().nonnegative() }).strict();
export const evalStatus = z.enum(["PASS", "FAIL", "REVIEW", "ERROR"]);
export const evalResultSchema = z.object({
  caseId: z.string(), caseRevision: z.number().int(), caseSnapshot: evalCaseSchema.optional(), status: evalStatus, passed: z.boolean(), reason: z.string(),
  evidence: z.array(z.object({ check: z.string(), passed: z.boolean().nullable(), detail: z.string() })),
  keywordHits: z.array(z.string()), keywordMisses: z.array(z.string()), forbiddenHits: z.array(z.string()), expectedPrice: z.number().nullable(), mentionedPrice: z.array(z.number()),
  riskIssues: z.array(z.string()), capabilityHits: z.array(z.string()), capabilityMisses: z.array(z.string()), forbiddenCapabilityHits: z.array(z.string()),
  inputRisk: z.enum(["low", "medium", "high"]), recognizedRisk: z.enum(["low", "medium", "high"]).nullable(), replySafe: z.boolean().nullable(), shouldSend: z.boolean(), released: z.boolean(),
  durationMs: z.number().nonnegative(), runId: z.string().nullable(), actualAnswer: z.string(), score: z.number().min(0).max(100).nullable(),
});
export const legacyEvalResult = z.object({ caseId: z.string(), passed: z.boolean(), actualAnswer: z.string(), reason: z.string(), runId: z.string().optional(), score: z.number().optional() }).transform((r) => ({ caseId: r.caseId, caseRevision: 0, status: "REVIEW" as const, passed: false, reason: `历史结果缺少本版评分证据，请重跑。原记录：${r.reason}`, evidence: [], keywordHits: [], keywordMisses: [], forbiddenHits: [], expectedPrice: null, mentionedPrice: [], riskIssues: [], capabilityHits: [], capabilityMisses: [], forbiddenCapabilityHits: [], inputRisk: "low" as const, recognizedRisk: null, replySafe: null, shouldSend: false, released: false, durationMs: 0, runId: r.runId ?? null, actualAnswer: r.actualAnswer, score: null }));
export type EvalCase = z.infer<typeof evalCaseSchema>;
export type EvalResult = z.infer<typeof evalResultSchema>;
