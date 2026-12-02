import { apiError, parseBody } from "@/lib/api";
import { plannerState, savePlanner } from "@/lib/admin/planner";
import { plannerUpdateSchema } from "@/lib/admin/contracts";
export const runtime = "nodejs";
export async function GET() { try { return Response.json(await plannerState()); } catch (e) { return apiError(e); } }
export async function PUT(request: Request) { try { return Response.json(await savePlanner(await parseBody(request, plannerUpdateSchema))); } catch (e) { return apiError(e); } }
