import { listSkills } from "@/lib/registry/skills";
import { listTools } from "@/lib/registry/tools";
import { apiError } from "@/lib/api";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() { try { const [skills, tools] = await Promise.all([listSkills(true), listTools(true)]); return Response.json({ skills, tools, mode: "audited-agent-pipeline" }); } catch (e) { return apiError(e); } }
