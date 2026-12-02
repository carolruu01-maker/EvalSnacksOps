import "server-only";
import { getStore } from "@/lib/store";
import { createProvider, providerSettings } from "@/lib/llm/provider";
import { RegistryError } from "@/lib/registry/errors";
import { AgentError, publicError, withTimeout } from "@/lib/agent/errors";
import { parseModelJSON } from "@/lib/agent/planner";
import { z } from "zod";
import { modelUpdateSchema, modelSwitchSchema } from "./contracts";
import type { ProviderName } from "@/lib/agent/contracts";
export async function modelState() {
  const config = await getStore().read("llm-config");
  let active: Awaited<ReturnType<typeof providerSettings>> | null = null;
  let activeError: ReturnType<typeof publicError> | null = null;
  try { active = await providerSettings(); }
  catch (error) {
    // Keep the recovery UI available without pretending an invalid mode is active.
    if (!(error instanceof AgentError)) throw error;
    activeError = publicError(error);
  }
  const environment = ["LLM_PROVIDER", "LLM_MODEL", "OPENAI_API_KEY", "OPENAI_BASE_URL", "COZE_API_TOKEN", "COZE_CODING_API_KEY", "COZE_INTEGRATION_MODEL_BASE_URL"].map((name) => ({ name, configured: Boolean(process.env[name]?.trim()) }));
  const providers = [
    { id: "snacks-room-fixture", description: "演示稳定模式：确定性输出，无需外部密钥，真实执行工具与风险评分。" },
    { id: "openai-compatible", description: "通过 OpenAI 兼容 HTTP 接口调用真实模型，需要服务地址、密钥和模型名。" },
    { id: "coze", description: "通过 coze-coding-dev-sdk 调用真实模型，需要 Coze 密钥和模型名。" },
  ];
  return { config, active, activeError, environment, providers, models: [...new Map([{ provider: "snacks-room-fixture", id: "snacks-room-fixture-v1" }, ...config.models, ...(active?.model ? [{ provider: active.name, id: active.model }] : [])].map((m) => [`${m.provider}:${m.id}`, m])).values()] };
}
export async function updateModel(input: unknown, switching = false) {
  const parsed = switching ? modelSwitchSchema.parse(input) : modelUpdateSchema.parse(input);
  const { expectedRevision, ...values } = parsed;
  if (values.provider !== "snacks-room-fixture" && !values.model.trim()) throw new RegistryError(400, "MODEL_REQUIRED", "真实 Provider 必须填写默认模型名称。");
  await getStore().update("llm-config", (old) => {
    if (old.revision !== expectedRevision) throw new RegistryError(409, "CONFIG_CONFLICT", "模型配置已被修改，请刷新后重试。");
    const model = values.provider === "snacks-room-fixture" ? "snacks-room-fixture-v1" : values.model;
    return { ...old, ...values, model, managed: true, revision: old.revision + 1 };
  });
  return modelState();
}
export async function testModel(provider?: ProviderName) {
  const started = performance.now(); const client = await createProvider(provider);
  const text = await withTimeout((signal) => client.generate({ purpose: "skill", systemPrompt: '这是连接测试，不查询业务。只返回 JSON {"summary":"连接成功"}。', temperature: 0, maxTokens: 128, context: { userInput: "连接测试", conversationHistory: [], outputs: {}, skillId: "need-extraction", plan: { selectedSkills: [], selectedTools: [], mandatoryCapabilities: [], reasoning: "连接测试", disposition: "execute", risk: { level: "low", reasons: [] }, steps: [] } } }, signal), client.timeoutMs, "Provider 连接测试");
  parseModelJSON(text, z.object({ summary: z.string().min(1) }));
  // Never reflect upstream model text or credential-bearing transport errors.
  return { status: "SUCCESS", provider: client.name, model: client.model, durationMs: Math.max(1, Math.round(performance.now() - started)), message: client.name === "snacks-room-fixture" ? "演示稳定模式测试成功（未调用外部模型）。" : "模型服务已返回有效响应。" };
}
export type ModelState = Awaited<ReturnType<typeof modelState>>;
