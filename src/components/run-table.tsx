import { statusLabels } from "@/lib/agent/labels";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { formatTime } from "@/lib/utils";
import type { Run } from "@/lib/types";
export function RunTable({ runs }: { runs: Run[] }) {
  if (!runs.length) return <EmptyState />;
  return <div className="overflow-x-auto"><table className="data-table"><thead><tr><th>用户问题 / 运行</th><th>识别意图</th><th>状态</th><th>耗时</th><th>运行时间</th></tr></thead><tbody>{runs.map((run) => <tr key={run.id}><td className="max-w-80"><Link href={`/runs/${run.id}`} className="block truncate font-medium hover:text-primary hover:underline">{run.question}</Link><p className="mt-1 font-mono text-xs text-stone-400">{run.id.slice(0, 12)}</p></td><td className="whitespace-nowrap text-stone-600">{run.plan?.mandatoryCapabilities.join(" / ") || "历史记录"}</td><td><Badge tone={run.status === "SUCCESS" ? "success" : "warning"}>{statusLabels[run.status]}</Badge></td><td className="whitespace-nowrap text-stone-600">{run.durationMs} ms</td><td className="whitespace-nowrap text-stone-500">{formatTime(run.createdAt)}</td></tr>)}</tbody></table></div>;
}
