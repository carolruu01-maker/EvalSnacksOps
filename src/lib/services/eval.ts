import "server-only";
import { randomUUID } from "node:crypto";
import { getStore } from "@/lib/store";
import { executeRun } from "@/lib/agent/executor";
import { agentRequestSchema } from "@/lib/agent/contracts";
import { providerSettings } from "@/lib/llm/provider";
import { scoreEvalCase, summarizeResults } from "@/lib/eval/scorer";
import type { EvalResult } from "@/lib/eval/contracts";
export async function runEvaluation() {
  const cases = (await getStore().read("eval_cases")).filter((c) => c.enabled); const provider = (await providerSettings()).name;
  const results: EvalResult[] = [];
  for (const item of cases) {
    // Expectations are never injected into mandatoryCapabilities: doing so would bias the evaluation.
    const run = await executeRun(agentRequestSchema.parse({ userInput: item.question, source: "eval", provider }));
    results.push({ ...scoreEvalCase(item, run), caseSnapshot: item });
  }
  const batch = { id: randomUUID(), name: "客服主链路回归", createdAt: new Date().toISOString(), ...summarizeResults(results), results, mode: provider };
  await getStore().update("eval_batches", (batches) => [batch, ...batches]); return batch;
}
