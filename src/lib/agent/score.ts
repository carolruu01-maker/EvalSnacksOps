import type { RunRecord } from "./contracts";
export function scoreRun(run: RunRecord): NonNullable<RunRecord["scoreResult"]> {
  const checks = [
    { name: "Plan 校验", passed: !!run.plan && !run.validationErrors.some((e) => e.severity === "error"), reason: run.validationErrors.map((e) => e.message).join("；") || "计划能力与顺序校验通过" },
    { name: "执行完整性", passed: run.steps.length > 0 && !run.steps.some((s) => s.status === "ERROR" || s.status === "RUNNING"), reason: "所有已执行步骤必须成功，不允许隐藏工具或 Skill 错误" },
    { name: "回复生成", passed: !!run.finalReply && run.steps.some((s) => s.name === "response-generator" && s.status === "SUCCESS"), reason: "必须真实执行回复生成 Skill" },
    { name: "风险检查", passed: run.riskResult.decision === "ALLOW" && run.steps.some((s) => s.name === "risk-check" && s.status === "SUCCESS"), reason: run.riskResult.summary },
    { name: "必需工具", passed: !!run.plan && run.plan.selectedTools.every((id) => run.steps.some((s) => s.type === "tool" && s.name === id && s.status === "SUCCESS")), reason: "计划中的工具均应有成功的执行证据" },
  ];
  const score = checks.filter((c) => c.passed).length * 20;
  return { score, checks, report: `执行评分 ${score}/100。${checks.filter((c) => !c.passed).map((c) => `${c.name}未通过：${c.reason}`).join("；") || "计划、执行、回复及风险证据完整。"}` };
}
