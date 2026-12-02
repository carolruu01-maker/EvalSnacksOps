import { apiError, parseBody } from "@/lib/api";
import { modelState, updateModel } from "@/lib/admin/models";
import { modelUpdateSchema } from "@/lib/admin/contracts";
export const runtime = "nodejs";
export async function GET() { try { return Response.json(await modelState()); } catch (e) { return apiError(e); } }
export async function PUT(request: Request) { try { return Response.json(await updateModel(await parseBody(request, modelUpdateSchema))); } catch (e) { return apiError(e); } }
