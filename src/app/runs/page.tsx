import { getStore } from "@/lib/store";
import { PageHeading } from "@/components/page-heading";
import { RunTable } from "@/components/run-table";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
export const dynamic = "force-dynamic";
export const metadata = { title: "运行记录" };
export default async function Page() {
  const [runs, tickets] = await Promise.all([getStore().read("runs"), getStore().read("tickets")]);
  return <><PageHeading eyebrow="Run history" title="运行记录" description="追溯每次客服演练，点击问题查看回复与执行步骤。" /><section className="panel mb-6"><RunTable runs={runs.toSorted((a,b) => b.createdAt.localeCompare(a.createdAt))} /></section><section className="panel"><div className="panel-heading"><h2 className="panel-title">人工接管工单</h2><Badge>{tickets.filter((t) => t.status === "open").length} 条待处理</Badge></div>{!tickets.length ? <EmptyState title="暂无接管工单" description="在运行结果中点击“接管”可创建工单。" /> : <ul className="divide-y divide-border">{tickets.map((t) => <li key={t.id} className="flex items-center justify-between gap-4 px-6 py-4"><div className="min-w-0"><p className="truncate text-sm font-medium">{t.subject}</p><p className="mt-1 text-xs text-stone-500">工单 {t.id.slice(0, 12)}</p></div><Badge tone={t.status === "open" ? "warning" : "success"}>{t.status === "open" ? "待处理" : "已解决"}</Badge></li>)}</ul>}</section></>;
}
