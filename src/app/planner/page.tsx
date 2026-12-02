import { plannerState } from "@/lib/admin/planner";
import { PlannerManager } from "@/components/planner-manager";
import { PageHeading } from "@/components/page-heading";
export const dynamic = "force-dynamic";
export const metadata = { title: "Planner 管理" };
export default async function Page() { const state = await plannerState(); return <><PageHeading eyebrow="Planner management" title="Planner 管理" description="保存规划 Prompt、可用能力与必需能力，预览与真实运行使用同一配置。" /><PlannerManager initial={state} /></>; }
