import { PageHeading } from "@/components/page-heading";
import { AgentWorkspace } from "@/components/agent-workspace";
import { providerSettings } from "@/lib/llm/provider";
export const dynamic = "force-dynamic";
export default async function Page() { const config = await providerSettings(); return <><PageHeading eyebrow="Agent workspace" title="客服 Agent 工作台" description="从计划到执行、风险检查与评分，每一步都可查看和追溯。" /><AgentWorkspace defaultProvider={config.name} /></>; }
