import { apiError, parseBody } from "@/lib/api";
import { previewPlanner } from "@/lib/admin/planner";
import { agentRequestSchema } from "@/lib/agent/contracts";
export const runtime = "nodejs";
export async function POST(request: Request) { try { return Response.json(await previewPlanner(await parseBody(request, agentRequestSchema))); } catch (e) { return apiError(e); } }
