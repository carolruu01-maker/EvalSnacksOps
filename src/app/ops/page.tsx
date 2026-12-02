import { PageHeading } from "@/components/page-heading";
import { OpsCenter } from "@/components/ops/center";
export const metadata = { title: "运营中心" };
export default async function Page({ searchParams }: { searchParams: Promise<{ runId?: string | string[] }> }) { const { runId } = await searchParams; return <><PageHeading eyebrow="Operations center" title="运营中心" description="从运行发现问题，保存评分与标注，沉淀评测并追踪改进。" /><OpsCenter initialRunId={typeof runId === "string" ? runId.slice(0, 100) : undefined} /></>; }
