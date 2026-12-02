import { getStore } from "@/lib/store";
import { updateAnnotation } from "@/lib/ops/feedback";
import { annotationUpdate } from "@/lib/ops/contracts";
import { syncFeedback } from "@/lib/ops/improvements";
import { apiError, parseBody } from "@/lib/api";
import { RegistryError } from "@/lib/registry/errors";
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) { try { const { id } = await context.params; const row = (await getStore().read("annotations")).find((r) => r.id === id); if (!row) throw new RegistryError(404, "ANNOTATION_NOT_FOUND", "标注不存在。"); return Response.json(row); } catch(e) { return apiError(e); } }
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) { try { const row = await updateAnnotation((await context.params).id, await parseBody(request, annotationUpdate)); return Response.json({ ...row, warning: await syncFeedback() }); } catch(e) { return apiError(e); } }
