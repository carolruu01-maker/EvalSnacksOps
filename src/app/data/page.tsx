import { getStore } from "@/lib/store";
import { schemas, type Collection } from "@/lib/types";
import { PageHeading } from "@/components/page-heading";
import { Badge } from "@/components/ui/badge";
export const dynamic = "force-dynamic";
export const metadata = { title: "业务数据" };
const labels: Record<Collection, string> = { eval_jobs: "批量评测任务", "planner-config": "Planner 配置", "handoff-rules": "转人工规则", products: "商品", activities: "营销活动", coupons: "优惠券", orders: "订单", users: "用户", "return-policies": "售后政策", logistics: "物流", faq: "常见问题", tickets: "接管工单", skills: "技能", tools: "工具", "tools-config": "工具配置", "skill-versions": "技能版本", runs: "运行记录", ratings: "评分", annotations: "标注", improvements: "改进建议", eval_cases: "评测用例", eval_batches: "评测批次", "ab-tests": "A/B 实验", "llm-config": "模型配置", "runtime-fallback": "降级配置" };
export default async function Page() {
  const entries = await Promise.all((Object.keys(schemas) as Collection[]).map(async (key) => ({ key, data: await getStore().read(key) })));
  return <><PageHeading eyebrow="Data workspace" title="业务数据" description={`${entries.length} 个数据集合，均经过服务端结构校验。以下为虚构中文演示数据。`} /><section className="panel"><ul className="divide-y divide-border">{entries.map(({ key, data }) => <li key={key}><details className="group"><summary className="flex items-center justify-between gap-3 px-6 py-4"><div><span className="text-sm font-medium">{labels[key]}</span><span className="ml-3 font-mono text-xs text-stone-500">{key}.json</span></div><Badge>{Array.isArray(data) ? `${data.length} 条记录` : "配置对象"}</Badge></summary><pre className="max-h-80 overflow-auto border-t border-border bg-stone-50 px-6 py-4 text-xs leading-6">{JSON.stringify(data, null, 2)}</pre></details></li>)}</ul></section></>;
}
