import type { Capability, Plan, ValidationIssue } from "./contracts";
import type { SkillView, Tool } from "@/lib/registry/schemas";
import { capabilityRequirements } from "./capabilities";
export function validatePlan(plan: Plan, skills: SkillView[], tools: Tool[], mandatory: Capability[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const error = (code: string, message: string, stepId?: string) => issues.push({ code, message, severity: "error", ...(stepId ? { stepId } : {}) });
  for (const id of plan.selectedSkills) if (!skills.some((s) => s.id === id && s.enabled)) error("SKILL_UNAVAILABLE", `Skill ${id} 不存在或已停用。`);
  for (const id of plan.selectedTools) if (!tools.some((t) => t.id === id && t.enabled)) error("TOOL_UNAVAILABLE", `Tool ${id} 不存在或已停用。`);
  for (const cap of new Set([...mandatory, ...plan.mandatoryCapabilities])) {
    if (!plan.mandatoryCapabilities.includes(cap)) error("MANDATORY_OMITTED", `遗漏必需能力 ${cap}。`);
    const required = capabilityRequirements[cap];
    for (const id of required.skills) if (!plan.selectedSkills.includes(id)) error(cap === "risk" ? "RISK_MISSING" : "SKILL_REQUIRED", `能力 ${cap} 缺少 Skill ${id}。`);
    for (const id of required.tools) if (!plan.selectedTools.includes(id)) error(cap === "pricing" ? "PRICE_TOOL_MISSING" : "TOOL_REQUIRED", `能力 ${cap} 缺少 Tool ${id}。`);
  }
  for (const id of ["need-extraction", "response-generator", "risk-check"]) if (!plan.selectedSkills.includes(id)) error("PIPELINE_INCOMPLETE", `主链路必须包含 ${id}。`);
  const extraction = plan.steps.filter((s) => s.type === "skill" && s.capabilityId === "need-extraction");
  if (extraction.length !== 1 || plan.steps[0] !== extraction[0]) error("EXTRACTION_ORDER", "need-extraction 必须且只能执行一次，并且必须是首个步骤。");
  const reserved = new Set(["__proto__", "constructor", "prototype"]);
  const ids = new Set<string>();
  function checkReferences(value: unknown, stepId: string) {
    if (Array.isArray(value)) { value.forEach((item) => checkReferences(item, stepId)); return; }
    if (!value || typeof value !== "object") return;
    const record = value as Record<string, unknown>;
    if (Object.hasOwn(record, "$ref")) {
      const path = typeof record.$ref === "string" ? record.$ref.split(".") : [];
      if (Object.keys(record).length !== 1 || path.length < 2 || !ids.has(path[0]) || path.some((part) => !part || reserved.has(part))) {
        error("INVALID_REFERENCE", "输入引用必须指向已排在当前步骤之前的步骤，且不能包含保留路径或其他字段。", stepId);
      }
      return;
    }
    Object.values(record).forEach((item) => checkReferences(item, stepId));
  }
  for (const step of plan.steps) {
    if (reserved.has(step.stepId)) error("RESERVED_STEP_ID", "stepId 不能使用对象保留名称。", step.stepId);
    checkReferences(step.input, step.stepId);
    if (ids.has(step.stepId)) error("DUPLICATE_STEP", "stepId 不得重复。", step.stepId); ids.add(step.stepId);
    if (step.type === "skill" && !plan.selectedSkills.includes(step.capabilityId)) error("UNDECLARED_SKILL", "步骤引用未选择的 Skill。", step.stepId);
    if (step.type === "tool") {
      if (!plan.selectedTools.includes(step.capabilityId)) error("UNDECLARED_TOOL", "步骤引用未选择的 Tool。", step.stepId);
      const owner = skills.find((s) => s.id === step.ownerSkill);
      if (!owner || !plan.selectedSkills.includes(owner.id) || !owner.requiredTools.includes(step.capabilityId)) error("TOOL_NOT_DECLARED", `Skill ${step.ownerSkill ?? "未指定"} 未声明 ${step.capabilityId}。`, step.stepId);
    }
  }
  for (const id of plan.selectedSkills) if (!plan.steps.some((s) => s.type === "skill" && s.capabilityId === id)) error("SKILL_NOT_SCHEDULED", `Skill ${id} 没有执行步骤。`);
  for (const id of plan.selectedTools) if (!plan.steps.some((s) => s.type === "tool" && s.capabilityId === id)) error("TOOL_NOT_SCHEDULED", `Tool ${id} 没有执行步骤。`);
  const responses = plan.steps.filter((s) => s.capabilityId === "response-generator");
  const risks = plan.steps.filter((s) => s.capabilityId === "risk-check");
  if (responses.length !== 1 || risks.length !== 1 || plan.steps.at(-1)?.capabilityId !== "risk-check" || plan.steps.at(-2)?.capabilityId !== "response-generator") error("UNSAFE_STEP_ORDER", "最终两个步骤必须依次为 response-generator 和 risk-check，且各执行一次。");
  return issues;
}
