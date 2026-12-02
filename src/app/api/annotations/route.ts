import { getStore } from "@/lib/store";
import { createAnnotation, filterFeedback } from "@/lib/ops/feedback";
import { annotationInput } from "@/lib/ops/contracts";
import { syncFeedback } from "@/lib/ops/improvements";
import { apiError, parseBody } from "@/lib/api";
export async function GET(request: Request) { try { return Response.json(filterFeedback(await getStore().read("annotations"), request)); } catch(e) { return apiError(e); } }
export async function POST(request: Request) { try { const row = await createAnnotation(await parseBody(request, annotationInput)); return Response.json({ ...row, warning: await syncFeedback() }, { status: 201 }); } catch(e) { return apiError(e); } }
