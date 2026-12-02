import { z } from "zod";
import { explainRun } from "@/lib/agent/records";
import { apiError, parseBody } from "@/lib/api";
export async function POST(request: Request) { try { const { runId } = await parseBody(request, z.strictObject({ runId: z.string().min(1).max(100) })); return Response.json(await explainRun(runId)); } catch (e) { return apiError(e); } }
