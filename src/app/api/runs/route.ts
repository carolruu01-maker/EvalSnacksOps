import { z } from "zod";
import { getStore } from "@/lib/store";
import { apiError, parseBody } from "@/lib/api";
import { createRun } from "@/lib/services/agent";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const search = new URL(request.url).searchParams;
    const page = z.coerce.number().int().min(1).parse(search.get("page") ?? 1);
    const limit = z.coerce.number().int().min(1).max(100).parse(search.get("limit") ?? 20);
    const runs = (await getStore().read("runs")).toSorted((a,b) => b.createdAt.localeCompare(a.createdAt));
    return Response.json({ items: runs.slice((page - 1) * limit, page * limit), total: runs.length, page, limit });
  } catch (e) { return apiError(e); }
}
export async function POST(request: Request) {
  try { const { input } = await parseBody(request, z.object({ input: z.string().trim().min(2).max(2000) })); return Response.json(await createRun(input), { status: 201 }); }
  catch (e) { return apiError(e); }
}
