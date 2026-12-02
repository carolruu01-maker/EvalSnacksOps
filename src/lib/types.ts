import { batchSchema } from "@/lib/eval/batch-contracts";
import { z } from "zod";
import { evalCaseSchema, evalResultSchema, legacyEvalResult } from "@/lib/eval/contracts";
import { summarizeResults } from "@/lib/eval/scorer";
export { evalCaseSchema } from "@/lib/eval/contracts";
import { ratingSchema, annotationSchema, improvementSchema, abTestSchema } from "@/lib/ops/contracts";
import { plannerConfigSchema } from "@/lib/admin/contracts";
import { skillSchema, toolSchema, skillVersionSchema } from "@/lib/registry/schemas";
import { runRecordSchema, llmConfigSchema, providerNameSchema } from "@/lib/agent/contracts";
import { legacyRunSchema } from "@/lib/agent/legacy";
export { skillSchema, toolSchema } from "@/lib/registry/schemas";

const id = z.string().min(1);
const money = z.number().nonnegative();
const timestamp = z.iso.datetime();
export const productSchema = z.object({ id, name: z.string(), category: z.string(), flavor: z.string(), price: money, stock: z.number().int().nonnegative(), description: z.string(), tags: z.array(z.string()), ingredients: z.array(z.string()), allergens: z.array(z.string()), nutrition: z.object({ per: z.literal("100g"), sugarG: money, energyKj: money, proteinG: money, fatG: money, sodiumMg: money }), safetyNote: z.string() });
export const activitySchema = z.object({ id, name: z.string(), description: z.string(), threshold: money, discount: money, rule: z.string(), applicableProductIds: z.array(id), status: z.enum(["active", "scheduled", "ended"]), startsAt: timestamp, endsAt: timestamp });
export const couponSchema = z.object({ id, name: z.string(), type: z.enum(["fixed", "percentage"]), threshold: money, discount: money, code: z.string(), rate: z.number().min(0).max(1).nullable(), startsAt: timestamp, endsAt: timestamp, applicableProductIds: z.array(id), newCustomerOnly: z.boolean(), stackable: z.boolean(), status: z.enum(["active", "expired"]) });
export const orderSchema = z.object({ id, userId: id, productIds: z.array(id), items: z.array(z.object({ productId: id, quantity: z.number().int().positive(), unitPrice: money })), total: money, status: z.enum(["paid", "shipped", "delivered", "refunded"]), logisticsStatus: z.string(), afterSalesStatus: z.enum(["none", "requested", "processing", "completed"]), trackingId: id.nullable(), createdAt: timestamp });
export const logisticsSchema = z.object({ id, orderId: id, carrier: z.string(), status: z.string(), events: z.array(z.object({ time: timestamp, description: z.string() })) });
export const runSchema = runRecordSchema;
export const evalBatchSchema = z.object({ id, name: z.string(), createdAt: timestamp, total: z.number().int(), passed: z.number().int(), results: z.array(z.union([evalResultSchema, legacyEvalResult])), mode: z.union([providerNameSchema, z.literal("local-rules")]) }).transform((batch) => ({ ...batch, ...summarizeResults(batch.results) }));
export const schemas = {
  products: z.array(productSchema),
  activities: z.array(activitySchema),
  coupons: z.array(couponSchema),
  orders: z.array(orderSchema),
  users: z.array(z.object({ id, name: z.string(), tier: z.string(), note: z.string(), isNewCustomer: z.boolean(), historicalOrderIds: z.array(id), preferences: z.object({ flavors: z.array(z.string()), avoidAllergens: z.array(z.string()), lowSugar: z.boolean() }) })),
  "return-policies": z.array(z.object({ id, name: z.string(), type: z.enum(["damage", "missing", "return", "refund"]), content: z.string(), evidence: z.array(z.string()), requiresHuman: z.boolean() })),
  logistics: z.array(logisticsSchema),
  faq: z.array(z.object({ id, question: z.string(), answer: z.string(), keywords: z.array(z.string()) })),
  tickets: z.array(z.object({ id, runId: id.nullable(), subject: z.string(), status: z.enum(["open", "resolved"]), priority: z.enum(["normal", "high"]), createdAt: timestamp })),
  skills: z.array(skillSchema),
  tools: z.array(toolSchema),
  "tools-config": z.object({ timeoutMs: z.number().int().positive(), retryLimit: z.number().int().nonnegative(), allowWrite: z.boolean(), provider: z.literal("local-json") }),
  "skill-versions": z.array(skillVersionSchema),
  runs: z.array(z.union([runRecordSchema, legacyRunSchema])),
  ratings: z.array(ratingSchema),
  annotations: z.array(annotationSchema),
  improvements: z.array(improvementSchema),
  eval_jobs: z.array(batchSchema),
  eval_cases: z.array(evalCaseSchema),
  eval_batches: z.array(evalBatchSchema),
  "ab-tests": z.array(abTestSchema),
  "llm-config": llmConfigSchema,
  "planner-config": plannerConfigSchema,
  "runtime-fallback": z.object({ enabled: z.boolean(), mode: z.literal("local-rules"), message: z.string(), humanHandoff: z.boolean() }),
  "handoff-rules": z.array(z.object({ id, name: z.string(), triggers: z.array(z.string()), priority: z.enum(["normal", "high"]), action: z.string(), customerMessage: z.string() })),
} as const;

export type Collection = keyof typeof schemas;
export type StoreData<K extends Collection> = z.infer<(typeof schemas)[K]>;
export type Product = z.infer<typeof productSchema>;
export type Skill = z.infer<typeof skillSchema>;
export type Tool = z.infer<typeof toolSchema>;
export type Run = z.infer<typeof runSchema>;
export type EvalBatch = z.infer<typeof evalBatchSchema>;
