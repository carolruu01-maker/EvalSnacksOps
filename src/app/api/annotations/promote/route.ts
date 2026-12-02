import { promoteAnnotation } from "@/lib/ops/feedback";
import { evalPromotionInput } from "@/lib/ops/contracts";
import { apiError, parseBody } from "@/lib/api";
export async function POST(request: Request) { try { return Response.json(await promoteAnnotation(await parseBody(request, evalPromotionInput)), { status: 201 }); } catch(e) { return apiError(e); } }
