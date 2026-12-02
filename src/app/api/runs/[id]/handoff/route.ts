import { z } from "zod";
import { handoffRun } from "@/lib/agent/records";
import { apiError, parseBody } from "@/lib/api";
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) { try { await parseBody(request, z.strictObject({})); return Response.json(await handoffRun((await context.params).id), { status: 201 }); } catch (e) { return apiError(e); } }
