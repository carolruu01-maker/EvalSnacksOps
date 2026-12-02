import { z } from "zod";
import { rescoreRun } from "@/lib/eval/service";
import { apiError, parseBody } from "@/lib/api";
export async function POST(request: Request) { try { const value = await parseBody(request, z.strictObject({ caseId: z.string(), runId: z.string(), expectedRevision: z.number().int().nonnegative() })); return Response.json(await rescoreRun(value.caseId, value.runId, value.expectedRevision)); } catch(e) { return apiError(e); } }
