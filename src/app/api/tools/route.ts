import { listTools } from "@/lib/registry/tools";
import { apiError } from "@/lib/api";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) { try { return Response.json(await listTools(new URL(request.url).searchParams.get("enabled") === "true")); } catch (e) { return apiError(e); } }
