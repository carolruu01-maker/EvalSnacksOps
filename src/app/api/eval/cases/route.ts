import { createEvalCase } from "@/lib/eval/service";
import { evalCaseInputSchema } from "@/lib/eval/contracts";
import { apiError, parseBody } from "@/lib/api";
export async function POST(request: Request) { try { return Response.json(await createEvalCase(await parseBody(request, evalCaseInputSchema)), { status: 201 }); } catch(e) { return apiError(e); } }
