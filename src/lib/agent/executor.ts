import "server-only";
import { randomUUID, createHash } from "node:crypto";
import { z } from "zod";
import { getStore } from "@/lib/store";
import { getSkill, hashSkill } from "@/lib/registry/skills";
import { listTools, executeTool } from "@/lib/registry/tools";
import type { ToolId } from "@/lib/tools/definitions";
import { createProvider, providerSettings } from "@/lib/llm/provider";
import type { LLMProvider, ExecutionContext } from "@/lib/llm/types";
import { AgentError, publicError, withTimeout } from "./errors";
import { agentRequestSchema, riskResultSchema, replySchema, runRecordSchema, type AgentRequest, type AgentEvent, type RunRecord, type TraceStep } from "./contracts";
import { plannerContext } from "@/lib/admin/planner";
import { inferCapabilities } from "./capabilities";
import { generatePlan, parseModelJSON, fallbackPlan } from "./planner";
import { validatePlan } from "./validator";
import { auditCandidate, combineRisk } from "./risk";
import { scoreRun } from "./score";

async function persist(run: RunRecord) {
  const valid = runRecordSchema.parse(run);
  await getStore().update("runs", (runs) => runs.some((r) => r.id === run.id) ? runs.map((r) => r.id === run.id ? valid : r) : [valid, ...runs]);
}
function resolveReferences(value: unknown, outputs: Record<string, unknown>): unknown {
  if (Array.isArray(value)) return value.map((v) => resolveReferences(v, outputs));
  if (value && typeof value === "object") {
    const object = value as Record<string, unknown>;
    if (typeof object.$ref === "string") {
      let current: unknown = outputs;
      for (const segment of object.$ref.split(".")) {
        if (["__proto__", "constructor", "prototype"].includes(segment) || !current || typeof current !== "object" || !Object.hasOwn(current, segment)) throw new AgentError("TOOL_INPUT_REFERENCE_MISSING", `工具输入引用 ${object.$ref} 不存在；请补充商品或订单信息。`);
        current = (current as Record<string, unknown>)[segment];
      }
      return current;
    }
    return Object.fromEntries(Object.entries(object).map(([key, v]) => [key, resolveReferences(v, outputs)]));
  }
  return value;
}
export async function executeRun(input: AgentRequest, emit: (event: AgentEvent) => void = () => {}, retryOf: string | null = null): Promise<RunRecord> {
  const request = agentRequestSchema.parse(input); const start = performance.now();
  const config = await getStore().read("llm-config");
  const requestedName = request.provider ?? (config.managed ? config.provider : (process.env.LLM_PROVIDER === "coze" || process.env.LLM_PROVIDER === "openai-compatible" || process.env.LLM_PROVIDER === "snacks-room-fixture" ? process.env.LLM_PROVIDER : config.provider));
  const run: RunRecord = { id: randomUUID(), question: request.userInput, source: request.source, conversationId: request.conversationId ?? randomUUID(), conversationHistory: request.conversationHistory, createdAt: new Date().toISOString(), status: "RUNNING", finalReply: "", plan: null, steps: [], riskResult: { decision: "NOT_CHECKED", level: "low", rules: [], summary: "尚未执行风险检查" }, durationMs: 0, error: null, provider: requestedName, model: "尚未解析", skillVersions: {}, toolVersions: {}, validationErrors: [], mandatoryCapabilities: inferCapabilities(request), scoreResult: null, retryOf, handoffAt: null };
  await persist(run); emit({ type: "start", data: { runId: run.id, conversationId: run.conversationId, provider: run.provider } });
  async function trace<T>(stepId: string, type: TraceStep["type"], name: string, value: unknown, operation: () => Promise<T>): Promise<T> {
    const started = performance.now();
    const step: TraceStep = { stepId, type, name, input: structuredClone(value), output: null, durationMs: 0, status: "RUNNING", error: null, startedAt: new Date().toISOString() };
    run.steps.push(step); await persist(run); emit({ type: "step", data: step });
    try { const output = await operation(); step.output = output ?? null; step.status = "SUCCESS"; return output; }
    catch (error) { step.error = publicError(error); step.status = "ERROR"; throw error; }
    finally { step.durationMs = Math.max(1, Math.round(performance.now() - started)); await persist(run); emit({ type: "step", data: step }); }
  }
  try {
    const provider = await trace("provider", "provider", "Provider 配置", { provider: requestedName }, async () => {
      const settings = await providerSettings(request.provider); run.provider = settings.name; run.model = settings.model || "未配置";
      await createProvider(request.provider); return settings;
    });
    const llm: LLMProvider = await createProvider(provider.name);
    const [{ context, config: plannerConfig }, toolConfig] = await Promise.all([plannerContext(request), getStore().read("tools-config")]);
    const { availableSkills, availableTools } = context;
    run.mandatoryCapabilities = context.mandatoryCapabilities;
    try { run.plan = await trace("planner", "planner", "Planner", { ...context, plannerVersion: plannerConfig.version, configuredPrompt: plannerConfig.prompt }, () => generatePlan(llm, context, plannerConfig.prompt)); }
    catch (error) {
      if (!(error instanceof AgentError) || error.code !== "MODEL_JSON_INVALID") throw error;
      run.error = publicError(error); run.plan = fallbackPlan(error.message, run.mandatoryCapabilities);
    }
    emit({ type: "plan", data: run.plan });
    await trace("validation", "validation", "Plan Validator", run.plan, async () => {
      run.validationErrors = validatePlan(run.plan!, availableSkills, availableTools, run.mandatoryCapabilities);
      if (run.validationErrors.some((e) => e.severity === "error")) throw new AgentError("PLAN_INVALID", "计划未通过校验，已阻断业务执行，请检查能力配置或接管。", false, run.validationErrors.map((e) => e.message));
      return { valid: true, issues: run.validationErrors };
    });
    const outputs: Record<string, unknown> = Object.create(null); let candidateReply = "";
    for (const planned of run.plan.steps) {
      const type = planned.capabilityId === "risk-check" ? "risk" : planned.type;
      await trace(`exec-${planned.stepId}`, type, planned.capabilityId, planned.input, async () => {
        const resolved = resolveReferences(planned.input, outputs);
        run.steps.at(-1)!.input = resolved;
        let result: unknown;
        if (planned.type === "tool") {
          const owner = await getSkill(planned.ownerSkill!);
          if (!owner.enabled || !owner.requiredTools.includes(planned.capabilityId)) throw new AgentError("TOOL_NOT_DECLARED", "所属 Skill 已停用或不再声明该工具。");
          const tool = (await listTools(true)).find((t) => t.id === planned.capabilityId);
          if (!tool) throw new AgentError("TOOL_UNAVAILABLE", "工具已停用或不存在。");
          run.toolVersions[tool.id] = `v2:${createHash("sha256").update(JSON.stringify(tool)).digest("hex")}`;
          result = await withTimeout(() => executeTool(tool.id as ToolId, resolved), toolConfig.timeoutMs, `Tool ${tool.id}`);
        } else {
          const skill = await getSkill(planned.capabilityId);
          const snapshot = availableSkills.find((s) => s.id === skill.id);
          if (!skill.enabled || !snapshot || hashSkill(skill) !== snapshot.hash) throw new AgentError("SKILL_CHANGED", "Skill 在运行中停用或发生修改，请重试。");
          run.skillVersions[skill.id] = `${skill.version}:${snapshot.hash}`;
          const executionContext: ExecutionContext = { userInput: request.userInput, conversationHistory: request.conversationHistory, plan: run.plan!, outputs, candidateReply, skillId: skill.id };
          run.steps.at(-1)!.input = { ...executionContext, outputs: structuredClone(outputs), systemPrompt: skill.systemPrompt, model: skill.model, temperature: skill.temperature, maxTokens: skill.maxTokens };
          const contract = skill.id === "risk-check" ? `只返回符合此 Schema 的 JSON：${JSON.stringify(z.toJSONSchema(riskResultSchema))}。必须审核候选回复而不是仅凭用户输入命中关键词。安全反诈提示应 ALLOW。` : skill.id === "response-generator" ? '只返回 JSON {"reply":"候选回复正文"}。只能依据工具证据，不得虚构业务结果。' : '只返回 JSON 对象，包含 summary、facts 或需要澄清的信息。';
          const text = await withTimeout((signal) => llm.generate({ purpose: skill.id === "risk-check" ? "risk" : "skill", systemPrompt: `${skill.systemPrompt}\n\n${contract}`, context: executionContext, model: skill.model, temperature: skill.temperature, maxTokens: skill.maxTokens }, signal), llm.timeoutMs, `Skill ${skill.id}`);
          if (skill.id === "response-generator") {
            result = parseModelJSON(text, z.object({ reply: replySchema })); candidateReply = (result as { reply: string }).reply;
          } else if (skill.id === "risk-check") {
            const reviewed = parseModelJSON(text, riskResultSchema);
            if (reviewed.decision === "NOT_CHECKED") throw new AgentError("RISK_NOT_CHECKED", "风险审核未形成有效结论，回复未发送。");
            const safetyInput = [...request.conversationHistory.filter((m) => m.role === "user").map((m) => m.content), request.userInput].join("\n");
            run.riskResult = combineRisk(reviewed, auditCandidate(safetyInput, candidateReply, outputs)); result = run.riskResult;
          } else result = parseModelJSON(text, z.record(z.string(), z.unknown()));
        }
        outputs[planned.stepId] = { type: planned.type, capabilityId: planned.capabilityId, output: result };
        return result;
      });
    }
    if (run.riskResult.decision !== "ALLOW") throw new AgentError("RISK_BLOCKED", "候选回复存在风险，已阻断发送。请人工核实。", false);
    run.finalReply = candidateReply;
    run.status = run.error ? "DEGRADED" : run.plan.disposition === "handoff" ? "HANDOFF" : run.plan.disposition === "clarify" ? "DEGRADED" : "SUCCESS";
  } catch (error) {
    run.error = publicError(error); run.status = ["PLAN_INVALID", "RISK_BLOCKED", "RISK_NOT_CHECKED"].includes(run.error.code) ? "BLOCKED" : "ERROR";
    run.finalReply = `本次运行未完成，未发送未经核实的业务回复。${run.error.message}`;
    emit({ type: "error", data: { runId: run.id, ...run.error } });
  }
  run.durationMs = Math.max(1, Math.round(performance.now() - start));
  const outcome = run.status;
  run.status = "RUNNING";
  await trace("score", "score", "执行评分与报告", { status: outcome }, async () => {
    // Exclude the score step itself while it is still RUNNING.
    run.scoreResult = scoreRun({ ...run, status: outcome, steps: run.steps.filter((s) => s.type !== "score") }); return run.scoreResult;
  });
  run.status = outcome;
  run.durationMs = Math.max(1, Math.round(performance.now() - start)); await persist(run);
  emit({ type: "reply", data: { runId: run.id, finalReply: run.finalReply, riskResult: run.riskResult } });
  emit({ type: "done", data: run }); return run;
}
