import { apiError, parseBody } from "@/lib/api";
import { updateModel } from "@/lib/admin/models";
import { modelSwitchSchema } from "@/lib/admin/contracts";
export const runtime = "nodejs";
export async function POST(request: Request) { try { return Response.json(await updateModel(await parseBody(request, modelSwitchSchema), true)); } catch (e) { return apiError(e); } }
