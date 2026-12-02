import { z } from "zod";
import { retryRun } from "@/lib/agent/records";
import { apiError, parseBody } from "@/lib/api";
export const runtime = "nodejs";
export async function POST(request: Request) { try { const { runId } = await parseBody(request, z.strictObject({ runId: z.string().min(1).max(100) })); return Response.json(await retryRun(runId), { status: 201 }); } catch (e) { return apiError(e); } }
