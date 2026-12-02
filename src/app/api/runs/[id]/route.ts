import { getRun } from "@/lib/agent/records";
import { apiError } from "@/lib/api";
export const dynamic = "force-dynamic";
export async function GET(_: Request, context: { params: Promise<{ id: string }> }) { try { return Response.json(await getRun((await context.params).id)); } catch (e) { return apiError(e); } }
