import { getStore } from "@/lib/store";
import { createRating, filterFeedback } from "@/lib/ops/feedback";
import { ratingInput } from "@/lib/ops/contracts";
import { syncFeedback } from "@/lib/ops/improvements";
import { apiError, parseBody } from "@/lib/api";
export async function GET(request: Request) { try { return Response.json(filterFeedback(await getStore().read("ratings"), request)); } catch(e) { return apiError(e); } }
export async function POST(request: Request) { try { const rating = await createRating(await parseBody(request, ratingInput)); return Response.json({ ...rating, warning: await syncFeedback() }, { status: 201 }); } catch(e) { return apiError(e); } }
