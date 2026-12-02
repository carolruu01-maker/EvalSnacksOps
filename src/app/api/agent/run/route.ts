import { getEvalCase, recordEvaluation } from "@/lib/eval/service";
import { RegistryError } from "@/lib/registry/errors";
import { agentRequestSchema } from "@/lib/agent/contracts";
import { executeRun } from "@/lib/agent/executor";
import { publicError } from "@/lib/agent/errors";
import { apiError, parseBody } from "@/lib/api";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  try {
    const input = await parseBody(request, agentRequestSchema);
    const evalCase = input.evalCaseId ? await getEvalCase(input.evalCaseId, true, input.evalCaseRevision) : null;
    if (evalCase && (evalCase.question !== input.userInput || input.conversationHistory.length || input.mandatoryCapabilities.length)) throw new RegistryError(400, "EVAL_INPUT_MISMATCH", "评测必须使用用例原问题，不能注入额外上下文或必需能力。");
    if (evalCase) input.source = "eval";
    const encoder = new TextEncoder(); let closed = false;
    const stream = new ReadableStream({
      start(controller) {
        const send = (event: { type: string; data: unknown }) => { if (!closed) controller.enqueue(encoder.encode(`event: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`)); };
        void executeRun(input, (event) => { if (event.type !== "done") send(event); }).then(async (run) => {
          if (evalCase) {
            try { send({ type: "evaluation", data: await recordEvaluation(evalCase, run) }); }
            catch (error) { send({ type: "error", data: { ...publicError(error), code: "EVAL_SAVE_FAILED", message: "运行已保存，但评分报告保存失败，请重试评分。", runId: run.id } }); }
          }
          send({ type: "done", data: run });
        }).catch((error) => { send({ type: "error", data: publicError(error) }); send({ type: "done", data: { status: "ERROR", persisted: false, error: publicError(error) } }); }).finally(() => { if (!closed) { closed = true; controller.close(); } });
      },
      // Disconnecting the viewer does not discard the server-side audit trail.
      cancel() { closed = true; },
    });
    return new Response(stream, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" } });
  } catch (error) { return apiError(error); }
}
