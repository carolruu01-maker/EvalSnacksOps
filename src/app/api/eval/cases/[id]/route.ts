import { z } from "zod";
import { editEvalCase, deleteEvalCase } from "@/lib/eval/service";
import { evalCasePatchSchema } from "@/lib/eval/contracts";
import { apiError, parseBody } from "@/lib/api";
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) { try { return Response.json(await editEvalCase((await context.params).id, await parseBody(request, evalCasePatchSchema))); } catch(e) { return apiError(e); } }
export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) { try { const value = await parseBody(request, z.strictObject({ expectedRevision: z.number().int().nonnegative() })); return Response.json(await deleteEvalCase((await context.params).id, value.expectedRevision)); } catch(e) { return apiError(e); } }
