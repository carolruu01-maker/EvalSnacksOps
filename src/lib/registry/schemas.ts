import { z } from "zod";
export const registryId = z.string().min(1).max(80).regex(/^[a-zA-Z0-9\u4e00-\u9fff][a-zA-Z0-9_\u4e00-\u9fff-]*$/, "ID 不能包含路径或特殊字符");
export const skillSchema = z.object({
  id: registryId, name: z.string().min(1).max(100), description: z.string().max(1000), enabled: z.boolean(),
  model: z.string().min(1).max(100), temperature: z.number().min(0).max(2), maxTokens: z.number().int().min(64).max(32768),
  requiredTools: z.array(registryId).max(30), version: z.string().regex(/^\d+\.\d+\.\d+$/),
  filePath: z.string().min(1).max(150), systemPrompt: z.string().min(1).max(30000), updatedAt: z.iso.datetime(),
});
export const toolSchema = z.object({
  id: registryId, name: z.string(), description: z.string(), enabled: z.boolean(), category: z.enum(["read", "write"]),
  inputSchema: z.record(z.string(), z.unknown()), outputSchema: z.record(z.string(), z.unknown()),
  exampleInput: z.record(z.string(), z.unknown()), exampleOutput: z.record(z.string(), z.unknown()).optional(), testEndpoint: z.string(),
});
export const skillVersionSchema = z.object({
  id: z.string(), skillId: registryId, version: z.string(), createdAt: z.iso.datetime(), changeNote: z.string().min(1).max(1000),
  hash: z.string().regex(/^[a-f0-9]{64}$/), kind: z.enum(["initial", "before-edit", "manual"]), snapshot: skillSchema,
});
export type Skill = z.infer<typeof skillSchema>;
export type SkillVersion = z.infer<typeof skillVersionSchema>;
export type Tool = z.infer<typeof toolSchema>;
export type SkillView = Skill & { hash: string };
export const skillEditSchema = z.strictObject({
  name: skillSchema.shape.name, description: skillSchema.shape.description, model: skillSchema.shape.model,
  temperature: skillSchema.shape.temperature, maxTokens: skillSchema.shape.maxTokens,
  requiredTools: skillSchema.shape.requiredTools, systemPrompt: skillSchema.shape.systemPrompt,
  expectedHash: z.string().regex(/^[a-f0-9]{64}$/), changeNote: z.string().trim().min(1).max(1000),
});
