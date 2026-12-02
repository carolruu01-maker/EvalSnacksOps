import "server-only";
import { getStore } from "@/lib/store";
import type { Collection, StoreData } from "@/lib/types";
export async function opsOverview() {
  const errors: Record<string, string> = {};
  async function read<K extends Collection>(key: K, fallback: StoreData<K>): Promise<StoreData<K>> {
    try { return await getStore().read(key); } catch { errors[key] = "此数据暂不可用，请重试或检查服务端文件。"; return fallback; }
  }
  const [runs, ratings, annotations, improvements, abTests, versions, skills] = await Promise.all([read("runs", []), read("ratings", []), read("annotations", []), read("improvements", []), read("ab-tests", []), read("skill-versions", []), read("skills", [])]);
  const completed = runs.filter((r) => r.status !== "RUNNING");
  return { errors, metrics: { total: runs.length, successRate: completed.length ? completed.filter((r) => r.status === "SUCCESS").length / completed.length : 0, averageMs: completed.length ? Math.round(completed.reduce((n, r) => n + r.durationMs, 0) / completed.length) : 0, handoffRate: completed.length ? completed.filter((r) => r.status === "HANDOFF" || r.handoffAt).length / completed.length : 0, risk: ["low", "medium", "high"].map((level) => ({ level, count: runs.filter((r) => r.riskResult.level === level).length })) },
    failedSteps: runs.flatMap((r) => r.steps.filter((s) => s.status === "ERROR").map((s) => ({ runId: r.id, name: s.name, type: s.type, error: s.error }))).slice(0, 50),
    runs: runs.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 200).map((r) => ({ id: r.id, question: r.question, finalReply: r.finalReply, status: r.status, createdAt: r.createdAt, durationMs: r.durationMs })), ratings, annotations, improvements, abTests, versions, skills };
}
export type OpsOverview = Awaited<ReturnType<typeof opsOverview>>;
