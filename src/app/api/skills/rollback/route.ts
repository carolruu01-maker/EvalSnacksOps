import { rollbackSkill, rollbackInput } from "@/lib/ops/versions";
import { apiError, parseBody } from "@/lib/api";
export async function POST(request: Request) { try { return Response.json(await rollbackSkill(await parseBody(request, rollbackInput))); } catch(e) { return apiError(e); } }
