import { z } from "zod";
import { executeTool } from "@/lib/registry/tools";
import type { ToolId } from "@/lib/tools/definitions";
import { apiError, parseBody } from "@/lib/api";
export const runtime = "nodejs";
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const started = performance.now(); const id = (await context.params).id;
  let input: unknown = null;
  try {
    ({ input } = await parseBody(request, z.strictObject({ input: z.record(z.string(), z.unknown()) })));
    return Response.json({ toolId: id, input, output: await executeTool(id as ToolId, input), status: "SUCCESS", durationMs: Math.max(1, Math.round(performance.now() - started)), source: "data JSON" });
  } catch (e) { const response = apiError(e); return Response.json({ ...await response.json(), toolId: id, input, output: null, status: "ERROR", durationMs: Math.max(1, Math.round(performance.now() - started)) }, { status: response.status }); }
}
