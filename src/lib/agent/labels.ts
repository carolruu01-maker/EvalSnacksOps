import type { RunRecord } from "./contracts";
export const statusLabels: Record<RunRecord["status"], string> = { RUNNING: "执行中", SUCCESS: "已完成", ERROR: "执行错误", BLOCKED: "已阻断", HANDOFF: "需人工处理", DEGRADED: "已降级 / 待澄清" };
