import { BatchReport } from "@/components/eval/batches";
import { PageHeading } from "@/components/page-heading";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <><PageHeading eyebrow="Batch evaluation" title="批次报告" description="本次真实运行的回复、Trace 和规则评分证据。" /><BatchReport id={(await params).id} /></>;
}
