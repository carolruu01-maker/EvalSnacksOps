import "server-only";
import { getStore } from "@/lib/store";
import { listSkills } from "@/lib/registry/skills";
import { listTools } from "@/lib/registry/tools";
import { RegistryError } from "@/lib/registry/errors";
import { createProvider } from "@/lib/llm/provider";
import { inferCapabilities } from "@/lib/agent/capabilities";
import { generatePlan, fallbackPlan } from "@/lib/agent/planner";
import { validatePlan } from "@/lib/agent/validator";
import { AgentError, publicError } from "@/lib/agent/errors";
import type { AgentRequest } from "@/lib/agent/contracts";
import { plannerUpdateSchema, type PlannerConfig } from "./contracts";

export async function plannerState() {
  const [config, skills, tools] = await Promise.all([getStore().read("planner-config"), listSkills(), listTools()]);
  return { config, skills, tools };
}
export async function plannerContext(request: AgentRequest, config?: PlannerConfig) {
  const state = await plannerState();
  const saved = config ?? state.config;
  const mandatoryCapabilities = [...new Set([...inferCapabilities(request), ...saved.mandatoryCapabilities])];
  return { config: saved, context: { userInput: request.userInput, conversationHistory: request.conversationHistory, mandatoryCapabilities,
    availableSkills: state.skills.filter((s) => s.enabled && (saved.skillIds === null || saved.skillIds.includes(s.id))),
    availableTools: state.tools.filter((t) => t.enabled && (saved.toolIds === null || saved.toolIds.includes(t.id))),
  } };
}
export async function savePlanner(input: unknown) {
  const { expectedVersion, ...next } = plannerUpdateSchema.parse(input);
  const { skills, tools } = await plannerState();
  for (const [ids, available] of [[next.skillIds, skills], [next.toolIds, tools]] as const) {
    if (ids?.some((id) => !available.some((item) => item.id === id && item.enabled))) throw new RegistryError(409, "CAPABILITY_UNAVAILABLE", "所选能力不存在或已停用，请刷新后重新选择。");
  }
  return getStore().update("planner-config", (old) => {
    if (old.version !== expectedVersion) throw new RegistryError(409, "CONFIG_CONFLICT", "Planner 已被修改，请刷新后重试。");
    return { ...next, version: old.version + 1, updatedAt: new Date().toISOString() };
  });
}
export async function previewPlanner(request: AgentRequest) {
  const started = performance.now(); const { context, config } = await plannerContext(request);
  const provider = await createProvider(request.provider);
  let plan; let error = null;
  try { plan = await generatePlan(provider, context, config.prompt); }
  catch (cause) { if (!(cause instanceof AgentError) || cause.code !== "MODEL_JSON_INVALID") throw cause; error = publicError(cause); plan = fallbackPlan(cause.message, context.mandatoryCapabilities); }
  const issues = validatePlan(plan, context.availableSkills, context.availableTools, context.mandatoryCapabilities);
  return { plan, issues, valid: !error && !issues.some((i) => i.severity === "error"), error, provider: provider.name, model: provider.model, version: config.version, durationMs: Math.max(1, Math.round(performance.now() - started)) };
}
