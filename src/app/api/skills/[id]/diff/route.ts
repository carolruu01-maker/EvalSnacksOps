import { z } from "zod";
import { skillDiff } from "@/lib/registry/skills";
import { apiError } from "@/lib/api";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try { const query = new URL(request.url).searchParams; const from = z.string().min(1).parse(query.get("from")); return Response.json(await skillDiff((await context.params).id, from, query.get("to") || undefined)); } catch (e) { return apiError(e); }
}
