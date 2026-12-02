import { z } from "zod";
import { capabilitySchema, llmConfigSchema, providerNameSchema } from "@/lib/agent/contracts";
export const plannerConfigSchema = z.object({
  version: z.number().int().positive(), updatedAt: z.iso.datetime(),
  prompt: z.string().trim().min(10).max(16000),
  skillIds: z.array(z.string()).max(100).nullable(), toolIds: z.array(z.string()).max(100).nullable(),
  mandatoryCapabilities: z.array(capabilitySchema).max(8),
});
export const plannerUpdateSchema = plannerConfigSchema.omit({ version: true, updatedAt: true }).extend({ expectedVersion: z.number().int().positive() }).strict();
export const modelEntrySchema = z.object({ provider: providerNameSchema, id: z.string().trim().min(1).max(100) });
export const modelUpdateSchema = llmConfigSchema.pick({ provider: true, model: true, temperature: true, enabled: true, timeoutMs: true }).extend({ models: z.array(modelEntrySchema).max(50), expectedRevision: z.number().int().nonnegative() }).strict();
export const modelSwitchSchema = z.strictObject({ provider: providerNameSchema, model: z.string().trim().max(100), expectedRevision: z.number().int().nonnegative() });
export type PlannerConfig = z.infer<typeof plannerConfigSchema>;
