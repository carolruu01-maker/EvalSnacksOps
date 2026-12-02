import { generatePrompt } from "@/lib/ops/improvements";
import { generateInput } from "@/lib/ops/contracts";
import { apiError, parseBody } from "@/lib/api";
export async function POST(request: Request) { try { return Response.json(await generatePrompt(await parseBody(request, generateInput))); } catch(e) { return apiError(e); } }
