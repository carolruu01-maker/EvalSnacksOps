import { z } from "zod";
import { annotateRun } from "@/lib/agent/records";
import { apiError, parseBody } from "@/lib/api";
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try { const input = await parseBody(request, z.strictObject({ label: z.string().trim().min(1).max(80), note: z.string().trim().min(1).max(2000) })); return Response.json(await annotateRun((await context.params).id, input.label, input.note), { status: 201 }); } catch (e) { return apiError(e); }
}
