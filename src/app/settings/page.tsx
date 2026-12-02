import { providerSettings } from "@/lib/llm/provider";
import { getStore } from "@/lib/store";
import { PageHeading } from "@/components/page-heading";
import { Badge } from "@/components/ui/badge";
export const dynamic = "force-dynamic";
export const metadata = { title: "运行配置" };
export default async function Page() {
  const [llm, tools] = await Promise.all([providerSettings(), getStore().read("tools-config")]);
  const rows = [["模型运行", llm.enabled ? "已启用" : "已停用"], ["Provider", llm.name], ["模型", llm.model || "尚未配置 LLM_MODEL"] , ["工具数据源", tools.provider], ["Agent 工具写入", tools.allowWrite ? "允许" : "禁止"], ["真实模式降级", "禁止静默降级；演示模式必须明确选择"], ["数据目录", "由 SNACKOPS_DATA_DIR 配置，默认项目 data/"], ["存储范围", "单个 Node.js 进程；按文件串行更新"], ["配置管理", "Planner 与模型可在管理页面保存；其他配置通过服务端 JSON 管理"]];
  return <><PageHeading eyebrow="Runtime settings" title="运行配置" description="明确环境能力与运行边界，方便后续接入模型和外部工具。" /><section className="panel"><div className="panel-heading"><h2 className="panel-title">当前运行环境</h2><Badge>开发骨架</Badge></div><dl className="divide-y divide-border">{rows.map(([label, value]) => <div key={label} className="grid gap-2 px-6 py-5 text-sm sm:grid-cols-[180px_1fr]"><dt className="text-stone-500">{label}</dt><dd>{value}</dd></div>)}</dl></section><p className="mt-5 text-sm leading-6 text-stone-500">支持 Coze SDK 和 OpenAI 兼容模型；密钥仅从服务端环境读取。尚未提供登录鉴权和真实电商接入。JSON 存储适合本地单进程验证；多实例部署时需替换为数据库。Skill 和 Tool 超时均记录为错误，不伪装成功。</p></>;
}
