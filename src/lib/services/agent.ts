import "server-only";
import { executeRun } from "@/lib/agent/executor";
import { agentRequestSchema } from "@/lib/agent/contracts";
import { handoffRun } from "@/lib/agent/records";
// Compatibility entry points delegate to the same audited pipeline.
export function createRun(input: string) { return executeRun(agentRequestSchema.parse({ userInput: input, source: "api" })); }
export const executeAgent = createRun;
export const handoff = handoffRun;
