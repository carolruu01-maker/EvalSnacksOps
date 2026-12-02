import { AgentWorkspace } from "@/components/agent-workspace";
import { PageHeading } from "@/components/page-heading";
import { providerSettings } from "@/lib/llm/provider";
export const dynamic = "force-dynamic";
export const metadata = { title: "客服聊天" };
export default async function Page() { return <><PageHeading eyebrow="Customer chat" title="零食客服对话" description="简化界面，同一条经过计划校验和风险检查的 Agent 链路。" /><AgentWorkspace defaultProvider={(await providerSettings()).name} compact /></>; }
