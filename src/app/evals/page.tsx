import { BatchCenter } from "@/components/eval/batches";
import { PageHeading } from "@/components/page-heading";
import { EvalCenter } from "@/components/eval/runner";
export const metadata = { title: "Eval 评测" };
export default function Page() { return <><PageHeading eyebrow="Evaluation" title="Eval 评测" description="管理用例，调用同一 Agent 主链路生成真实回复，再依据 Trace 和明确规则评分。" /><BatchCenter /><EvalCenter /></>; }
