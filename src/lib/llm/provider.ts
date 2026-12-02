import "server-only";
import { getStore } from "@/lib/store";
import { providerNameSchema, type ProviderName } from "@/lib/agent/contracts";
import { AgentError } from "@/lib/agent/errors";
import { fixtureGenerate } from "./fixture";
import type { GenerationRequest, LLMProvider } from "./types";
const env = (name: string) => process.env[name]?.trim() ?? "";
export async function providerSettings(requested?: ProviderName) {
  const config = await getStore().read("llm-config");
  const parsed = providerNameSchema.safeParse(requested ?? (config.managed ? config.provider : process.env.LLM_PROVIDER?.trim() ?? config.provider));
  if (!parsed.success) throw new AgentError("PROVIDER_INVALID", "LLM_PROVIDER 不受支持，请选择 coze、openai-compatible 或 snacks-room-fixture。");
  const name = parsed.data;
  const model = name === "snacks-room-fixture" ? "snacks-room-fixture-v1" : (config.managed && config.provider === name ? config.model : env("LLM_MODEL") || (config.provider === name && !config.model.includes("fixture") ? config.model : ""));
  return { name, model: model.trim(), enabled: config.enabled, timeoutMs: config.timeoutMs };
}
export async function createProvider(requested?: ProviderName): Promise<LLMProvider> {
  const settings = await providerSettings(requested);
  if (!settings.enabled) throw new AgentError("PROVIDER_DISABLED", "模型运行已停用，请在服务端 llm-config.json 中启用后重试。", false);
  const missing: string[] = [];
  if (settings.name !== "snacks-room-fixture" && !settings.model) missing.push("LLM_MODEL");
  const openaiKey = env("OPENAI_API_KEY"), openaiBase = env("OPENAI_BASE_URL"), cozeBase = env("COZE_INTEGRATION_MODEL_BASE_URL");
  const cozeKey = env("COZE_API_TOKEN") || env("COZE_CODING_API_KEY");
  if (settings.name === "openai-compatible" && !openaiKey) missing.push("OPENAI_API_KEY");
  if (settings.name === "openai-compatible" && !openaiBase) missing.push("OPENAI_BASE_URL");
  if (settings.name === "coze" && !cozeKey) missing.push("COZE_API_TOKEN（或 COZE_CODING_API_KEY）");
  if (missing.length) throw new AgentError("PROVIDER_CONFIG_MISSING", `真实模型配置缺失：${missing.join("、")}。请补齐环境变量，或在页面明确选择 snacks-room-fixture 演示模式；也可设置 LLM_PROVIDER=snacks-room-fixture。系统没有自动降级。`, false, missing);
  return {
    ...settings,
    async generate(request: GenerationRequest, signal: AbortSignal) {
      if (settings.name === "snacks-room-fixture") return fixtureGenerate(request);
      const messages = [{ role: "system" as const, content: request.systemPrompt }, { role: "user" as const, content: JSON.stringify({ task: request.purpose, context: request.context }) }];
      const model = request.model && request.model !== "local-rules" && request.model !== "inherit" ? request.model : settings.model;
      try {
        if (settings.name === "coze") {
          const { Config, LLMClient } = await import("coze-coding-dev-sdk");
          const client = new LLMClient(new Config({ apiKey: cozeKey, ...(cozeBase ? { modelBaseUrl: cozeBase } : {}), timeout: settings.timeoutMs, retryTimes: 0 }));
          const result = await client.invoke(messages, { model, temperature: request.temperature, thinking: "disabled", streaming: false });
          if (!result.content) throw new AgentError("PROVIDER_EMPTY_RESPONSE", "Coze 返回了空内容，请重试。", true);
          return result.content;
        }
        const url = new URL(openaiBase.replace(/\/$/, "") + "/chat/completions");
        if (!["https:", "http:"].includes(url.protocol)) throw new AgentError("PROVIDER_CONFIG_INVALID", "OPENAI_BASE_URL 必须是 HTTP(S) 地址，通常以 /v1 结尾。");
        const response = await fetch(url, { method: "POST", signal, headers: { Authorization: `Bearer ${openaiKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ model, messages, temperature: request.temperature, max_tokens: request.maxTokens, stream: false, ...(url.hostname === "api.deepseek.com" ? { thinking: { type: "disabled" } } : {}) }) });
        if (!response.ok) throw new AgentError("PROVIDER_HTTP_ERROR", `模型服务返回 HTTP ${response.status}，请检查密钥、模型名与服务地址。未切换到演示模式。`, response.status >= 500);
        const data = await response.json(); const content = data?.choices?.[0]?.message?.content;
        if (typeof content !== "string" || !content.trim()) throw new AgentError("PROVIDER_EMPTY_RESPONSE", "模型服务没有返回有效文本。", true);
        return content;
      } catch (error) {
        if (error instanceof AgentError) throw error;
        if (signal.aborted) throw new AgentError("STEP_TIMEOUT", "模型调用超时，请重试。", true);
        throw new AgentError("PROVIDER_REQUEST_FAILED", "模型服务调用失败，请检查网络、授权和配置。未切换到演示模式。", true);
      }
    },
  };
}
