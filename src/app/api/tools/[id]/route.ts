import { z } from "zod";
import { toggleTool } from "@/lib/registry/tools";
import { apiError, parseBody } from "@/lib/api";
export const runtime = "nodejs";
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try { const input = await parseBody(request, z.strictObject({ enabled: z.boolean() })); return Response.json(await toggleTool((await context.params).id, input.enabled)); } catch (e) { return apiError(e); }
}
