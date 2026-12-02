"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, Search, Power } from "lucide-react";
import { useMutation } from "@/hooks/use-mutation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import type { SkillView } from "@/lib/registry/schemas";
export function SkillList({ skills }: { skills: SkillView[] }) {
  const [search, setSearch] = useState(""); const [filter, setFilter] = useState("all");
  const { mutate, pending, error } = useMutation<SkillView>(); const router = useRouter();
  const shown = skills.filter((s) => `${s.id} ${s.name} ${s.description}`.toLowerCase().includes(search.toLowerCase()) && (filter === "all" || s.enabled === (filter === "enabled")));
  return <><div className="mb-5 flex flex-wrap items-center gap-3"><div className="relative min-w-60 flex-1"><Search className="absolute left-3 top-3.5 size-4 text-stone-400" /><input className="field search-field text-sm" aria-label="搜索 Skill" placeholder="搜索名称、ID 或场景" value={search} onChange={(e) => setSearch(e.target.value)} /></div><select aria-label="筛选 Skill 状态" className="field status-filter text-sm" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="all">全部状态</option><option value="enabled">已启用</option><option value="disabled">已停用</option></select><Badge>{shown.length} / {skills.length} 个 Skill</Badge></div>{error && <p role="alert" className="mb-4 text-sm text-red-700">{error}</p>}<section className="panel">{shown.length === 0 ? <EmptyState title="未找到匹配的 Skill" description="调整关键词或状态筛选后重试。" /> : <div className="overflow-x-auto"><table className="data-table"><thead><tr><th>Skill / 场景</th><th>版本与模型</th><th>工具依赖</th><th>状态</th><th>操作</th></tr></thead><tbody>{shown.map((s) => <tr key={s.id}><td className="min-w-64 max-w-96"><Link className="font-semibold hover:text-primary" href={`/skills/${encodeURIComponent(s.id)}`}>{s.name}</Link><p className="mt-1 font-mono text-xs text-stone-500">{s.id}</p><p className="mt-2 text-xs leading-5 text-stone-500">{s.description}</p></td><td><p className="font-mono text-sm">v{s.version}</p><p className="mt-1 whitespace-nowrap text-xs text-stone-500">{s.model}</p><p className="mt-1 text-xs text-stone-500">温度 {s.temperature} · {s.maxTokens} tokens</p></td><td className="min-w-40 max-w-64 break-words text-xs leading-6">{s.requiredTools.join("、") || "无依赖工具"}</td><td><Badge tone={s.enabled ? "success" : "neutral"}>{s.enabled ? "已启用" : "已停用"}</Badge></td><td><div className="flex gap-2"><Button asChild variant="outline" size="sm"><Link href={`/skills/${encodeURIComponent(s.id)}`}><Pencil />编辑</Link></Button><Button variant="ghost" size="sm" disabled={pending} onClick={async () => { const result = await mutate(`/api/skills/${encodeURIComponent(s.id)}`, { enabled: !s.enabled, expectedHash: s.hash }, "PATCH"); if (result) { toast.success(result.enabled ? "Skill 已启用" : "Skill 已停用，后续运行不再选择它"); router.refresh(); } }}><Power />{s.enabled ? "停用" : "启用"}</Button></div></td></tr>)}</tbody></table></div>}</section></>;
}
