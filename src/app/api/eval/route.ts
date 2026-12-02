import { evalState } from "@/lib/eval/service";
import { apiError } from "@/lib/api";
export const dynamic = "force-dynamic";
export async function GET(request: Request) { try { return Response.json(await evalState(new URL(request.url).searchParams.get("enabled") !== "all")); } catch(e) { return apiError(e); } }
