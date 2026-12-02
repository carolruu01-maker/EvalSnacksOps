import { z } from "zod";
import { listSkillVersions, saveSkillVersion } from "@/lib/registry/skills";
import { apiError, parseBody } from "@/lib/api";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
export async function GET(_: Request, context: Context) { try { return Response.json(await listSkillVersions((await context.params).id)); } catch (e) { return apiError(e); } }
export async function POST(request: Request, context: Context) {
  try { const input = await parseBody(request, z.strictObject({ changeNote: z.string().trim().min(1).max(1000), expectedHash: z.string().regex(/^[a-f0-9]{64}$/) })); return Response.json(await saveSkillVersion((await context.params).id, input.changeNote, input.expectedHash), { status: 201 }); } catch (e) { return apiError(e); }
}
