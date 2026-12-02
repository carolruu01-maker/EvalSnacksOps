import "server-only";
import type { Run } from "@/lib/types";
export function getRunTrend(runs: Run[], now = Date.now()) {
  const dateKey = (date: Date) => date.toLocaleDateString("en-CA", { timeZone: "Asia/Shanghai" });
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(now - (6 - i) * 86400000);
    const key = dateKey(date);
    const dayRuns = runs.filter((run) => dateKey(new Date(run.createdAt)) === key);
    return { date: date.toLocaleDateString("zh-CN", { timeZone: "Asia/Shanghai", month: "2-digit", day: "2-digit" }), success: dayRuns.filter((r) => r.status === "SUCCESS").length, handoff: dayRuns.filter((r) => r.status === "HANDOFF").length };
  });
}
