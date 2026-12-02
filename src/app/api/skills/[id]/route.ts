import { z } from "zod";
import { getSkill, hashSkill, updateSkill, toggleSkill } from "@/lib/registry/skills";
import { skillEditSchema } from "@/lib/registry/schemas";
import { apiError, parseBody } from "@/lib/api";
export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
export async function GET(_: Request, context: Context) { try { const skill = await getSkill((await context.params).id); return Response.json({ ...skill, hash: hashSkill(skill) }); } catch (e) { return apiError(e); } }
export async function PUT(request: Request, context: Context) { try { return Response.json(await updateSkill((await context.params).id, await parseBody(request, skillEditSchema))); } catch (e) { return apiError(e); } }
export async function PATCH(request: Request, context: Context) {
  try { const body = await parseBody(request, z.strictObject({ enabled: z.boolean(), expectedHash: z.string().regex(/^[a-f0-9]{64}$/) })); return Response.json(await toggleSkill((await context.params).id, body.enabled, body.expectedHash)); } catch (e) { return apiError(e); }
}
