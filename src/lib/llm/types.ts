import type { Capability, Plan, ProviderName } from "@/lib/agent/contracts";
import type { SkillView, Tool } from "@/lib/registry/schemas";
export type PlannerContext = { userInput: string; conversationHistory: { role: "user" | "assistant"; content: string }[]; availableSkills: SkillView[]; availableTools: Tool[]; mandatoryCapabilities: Capability[] };
export type ExecutionContext = { userInput: string; conversationHistory: PlannerContext["conversationHistory"]; plan: Plan; outputs: Record<string, unknown>; candidateReply?: string; skillId: string };
export type GenerationRequest = { purpose: "plan" | "skill" | "risk"; systemPrompt: string; context: PlannerContext | ExecutionContext; model?: string; temperature: number; maxTokens: number };
export interface LLMProvider { name: ProviderName; model: string; timeoutMs: number; generate(request: GenerationRequest, signal: AbortSignal): Promise<string> }
