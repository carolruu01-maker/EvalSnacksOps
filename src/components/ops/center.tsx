"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { OpsOverview } from "@/lib/ops/overview";
import { Feedback } from "./feedback";
import { Improvements } from "./improvements";
import { Versions } from "./versions";
async function readOverview(signal?: AbortSignal): Promise<OpsOverview> {
  const response = await fetch("/api/ops", { cache: "no-store", signal });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "运营数据读取失败");
  return result;
}
export function OpsCenter({ initialRunId = "" }: { initialRunId?: string }) {
  const [data, setData] = useState<OpsOverview | null>(null); const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [tab, setTab] = useState(initialRunId ? "feedback" : "monitor");
  const refresh = async () => {
    setLoading(true); setError("");
    try { setData(await readOverview()); }
    catch(e) { setError(e instanceof Error ? e.message : "网络异常，请重试"); }
    finally { setLoading(false); }
  };
  useEffect(() => {
    const controller = new AbortController();
    readOverview(controller.signal).then((result) => { if (!controller.signal.aborted) setData(result); })
      .catch((e) => { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "网络异常，请重试"); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);
  async function action(url: string, body: unknown, method = "POST") {
    setBusy(true); setError("");
    try { const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); const result = await response.json(); if (!response.ok) throw new Error(result.error || "操作失败"); toast.success("已保存到服务端"); if (result.warning) toast.warning(result.warning); await refresh(); return true; }
    catch(e) { const message = e instanceof Error ? e.message : "请求失败"; setError(message); toast.error(message); return false; }
    finally { setBusy(false); }
  }
  return <div className="min-w-0 space-y-5"><div className="flex flex-wrap gap-2">{[["monitor", "运行监控"], ["feedback", "评分与人工标注"], ["improvements", "改进建议与记录"], ["versions", "版本与 A/B"]].map(([key, label]) => <Button key={key} aria-pressed={tab === key} variant={tab === key ? "default" : "outline"} onClick={() => setTab(key)}>{label}</Button>)}<Button asChild variant="outline"><Link href="/evals">打开评测集与批次</Link></Button><Button variant="ghost" disabled={loading || busy} onClick={() => void refresh()}>刷新数据</Button></div>{error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"><p>{error}</p><Button className="mt-3" variant="outline" disabled={loading || busy} onClick={() => void refresh()}>重试读取</Button></div>}{loading && <p role="status" className="text-sm text-stone-500">正在读取运营数据…</p>}{data && <>{Object.entries(data.errors).map(([key, message]) => <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm" key={key}>{key}：{message} 其他模块仍可使用。</p>)}{tab === "monitor" && <Monitor data={data} />}{tab === "feedback" && <Feedback initialRunId={initialRunId} data={data} action={action} busy={busy || loading} />}{tab === "improvements" && <Improvements data={data} action={action} busy={busy || loading} />}{tab === "versions" && <Versions data={data} action={action} busy={busy || loading} />}</>}</div>;
}
function Monitor({ data }: { data: OpsOverview }) {
  const m = data.metrics;
  return <div className="space-y-6"><div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[["运行总数", m.total], ["成功率", `${(m.successRate * 100).toFixed(1)}%`], ["平均耗时", `${m.averageMs} ms`], ["人工接管率", `${(m.handoffRate * 100).toFixed(1)}%`]].map(([label, value]) => <div key={label} className="panel p-4"><p className="text-xs text-stone-500">{label}</p><p className="mt-3 break-words text-xl font-semibold">{data.errors.runs ? "—" : value}</p></div>)}</div><p className="text-xs text-stone-500">成功率、平均耗时和接管率以已结束运行计算；人工接管也保留历史 handoffAt 标记。</p><section className="panel p-5"><h2 className="mb-4 font-semibold">风险等级分布</h2><div className="flex flex-wrap gap-6">{m.risk.map((r) => <p key={r.level} className="text-sm">{({ low: "低风险", medium: "中风险", high: "高风险" })[r.level]}：{data.errors.runs ? "—" : r.count}</p>)}</div></section><section className="panel p-5"><h2 className="mb-4 font-semibold">失败步骤 · 最近 50 条</h2>{!data.failedSteps.length ? <p className="text-sm text-stone-500">暂无失败步骤。</p> : <ul className="space-y-3">{data.failedSteps.map((s, i) => <li className="break-words text-sm" key={`${s.runId}-${i}`}><Link className="text-primary" href={`/runs/${s.runId}`}>{s.name}</Link> · {s.type} · {s.error?.code}：{s.error?.message}</li>)}</ul>}</section><section className="panel"><div className="panel-heading"><h2 className="panel-title">最近运行 · 最多 200 条</h2><Link className="text-sm text-primary" href="/runs">查看全部运行</Link></div>{!data.runs.length && <p className="p-5 text-sm text-stone-500">暂无运行，请先到工作台运行一次。</p>}<ul className="divide-y divide-border">{data.runs.map((r) => <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-5"><div className="min-w-0 flex-1 basis-52"><Link href={`/runs/${r.id}`} className="break-words text-sm font-medium text-primary">{r.question}</Link><p className="mt-2 text-xs text-stone-500">{new Date(r.createdAt).toLocaleString("zh-CN")} · {r.status} · {r.durationMs} ms</p></div><Button asChild size="sm" variant="outline"><Link href={`/runs/${r.id}`}>打开详情</Link></Button></li>)}</ul></section></div>;
}
