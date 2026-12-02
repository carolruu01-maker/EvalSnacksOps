import { applyPrompt } from "@/lib/ops/improvements";
import { applyInput } from "@/lib/ops/contracts";
import { apiError, parseBody } from "@/lib/api";
export async function POST(request: Request) { try { return Response.json(await applyPrompt(await parseBody(request, applyInput))); } catch(e) { return apiError(e); } }
