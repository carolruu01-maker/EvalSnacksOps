import { listTools } from "@/lib/registry/tools";
import { PageHeading } from "@/components/page-heading";
import { ToolManager } from "@/components/tool-manager";
export const dynamic = "force-dynamic";
export const metadata = { title: "Tool 注册中心" };
export default async function Page() { return <><PageHeading eyebrow="Tool registry" title="Tool 注册中心" description="管理工具启停，查看输入输出契约，并测试真实业务数据。" /><ToolManager tools={await listTools()} /></>; }
