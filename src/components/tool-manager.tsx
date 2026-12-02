"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { useMutation } from "@/hooks/use-mutation";
import type { Tool } from "@/lib/registry/schemas";
function ToolTest({ tool }: { tool: Tool }) {
  const [input, setInput] = useState(JSON.stringify(tool.exampleInput, null, 2));
  const [result, setResult] = useState<unknown>(null); const [pending, setPending] = useState(false); const [error, setError] = useState("");
  async function test() {
    setResult(null); setError(""); let parsed;
    try { parsed = JSON.parse(input); } catch { setError("输入不是有效 JSON"); return; }
    setPending(true);
    try {
      const response = await fetch(tool.testEndpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ input: parsed }) });
      const value = await response.json(); setResult(value);
      if (!response.ok) throw new Error(value.error || "工具执行失败"); toast.success("服务端工具测试完成");
    } catch (e) { const message = e instanceof Error ? e.message : "网络错误，请重试"; setError(message); toast.error(message); }
    finally { setPending(false); }
  }
  return <div className="min-w-0 space-y-4 border-t border-border p-5"><details><summary className="text-sm">查看输入 / 输出 Schema</summary><pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap break-words text-xs">{JSON.stringify({ input: tool.inputSchema, output: tool.outputSchema }, null, 2)}</pre></details><details><summary className="text-sm">查看输出结构示例（非本次执行结果）</summary><pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap break-words text-xs">{tool.exampleOutput ? JSON.stringify(tool.exampleOutput, null, 2) : "暂无示例，请运行服务端测试。"}</pre></details><label className="block text-sm">测试输入 JSON<textarea disabled={pending} className="field mt-2 min-h-32 font-mono text-sm" value={input} onChange={(e) => setInput(e.target.value)} /></label><Button disabled={pending || !tool.enabled} onClick={test}>{pending ? "正在测试…" : "运行单项测试"}</Button>{!tool.enabled && <p className="text-sm text-stone-500">此工具已停用，请先启用再测试。</p>}{error && <p role="alert" className="text-sm text-red-700">{error}</p>}{result !== null ? <div aria-live="polite"><p className="mb-2 text-sm font-medium">服务端执行记录 · 输入、输出、耗时及错误</p><pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-stone-50 p-4 text-xs leading-6">{JSON.stringify(result, null, 2)}</pre></div> : <p className="text-sm text-stone-500">暂无测试结果</p>}</div>;
}
export function ToolManager({ tools }: { tools: Tool[] }) {
  const { mutate, pending, error } = useMutation<Tool>(); const router = useRouter();
  return <>{error && <p role="alert" className="mb-4 text-red-700">{error}</p>}<section className="panel divide-y divide-border">{!tools.length && <EmptyState title="暂无 Tool" description="请检查服务端工具注册数据。" />}{tools.map((tool) => <div className="min-w-0" key={tool.id}><div className="flex flex-wrap items-center justify-between gap-4 p-5"><div className="min-w-0 flex-1 basis-60"><h2 className="break-words font-semibold">{tool.name}</h2><p className="mt-1 break-all font-mono text-xs text-stone-500">{tool.id}</p><p className="mt-2 break-words text-sm text-stone-600">{tool.description}</p></div><div className="flex shrink-0 flex-wrap items-center gap-2"><Badge tone={tool.enabled ? "success" : "neutral"}>{tool.enabled ? "已启用" : "已停用"}</Badge><Button variant="outline" disabled={pending} onClick={async () => { const result = await mutate(`/api/tools/${tool.id}`, { enabled: !tool.enabled }, "PATCH"); if (result) { toast.success(result.enabled ? "工具已启用" : "工具已停用"); router.refresh(); } }}>{tool.enabled ? "停用" : "启用"}</Button></div></div><details><summary className="px-5 pb-4 text-sm text-primary">查看 Schema 与测试工具</summary><ToolTest tool={tool} /></details></div>)}</section></>;
}
