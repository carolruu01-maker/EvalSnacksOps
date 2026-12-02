import { listSkills } from "@/lib/registry/skills";
import { apiError } from "@/lib/api";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) { try { return Response.json(await listSkills(new URL(request.url).searchParams.get("enabled") === "true")); } catch (e) { return apiError(e); } }
