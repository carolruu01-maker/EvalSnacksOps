import { notFound } from "next/navigation";
import { getStore } from "@/lib/store";
import { PageHeading } from "@/components/page-heading";
import { RunResult } from "@/components/agent-workspace";
import { RunActions } from "@/components/run-actions";
export const dynamic = "force-dynamic";
export const metadata = { title: "运行详情" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const run = (await getStore().read("runs")).find((r) => r.id === id);
  if (!run) notFound();
  const annotations = (await getStore().read("annotations")).filter((a) => a.runId === id);
  return <><PageHeading eyebrow="Run trace" title="运行详情" description={run.question} /><div className="max-w-5xl"><RunActions run={run} annotations={annotations} /><RunResult run={run} /></div></>;
}
