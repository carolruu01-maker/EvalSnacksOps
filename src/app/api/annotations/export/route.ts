import { getStore } from "@/lib/store";
import { filterFeedback } from "@/lib/ops/feedback";
import { apiError } from "@/lib/api";
export async function GET(request: Request) { try { const rows = filterFeedback(await getStore().read("annotations"), request); return new Response(JSON.stringify({ format: "snackops-annotations-v1", exportedAt: new Date().toISOString(), count: rows.length, annotations: rows }, null, 2), { headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": 'attachment; filename="snackops-annotations.json"', "Cache-Control": "no-store" } }); } catch(e) { return apiError(e); } }
