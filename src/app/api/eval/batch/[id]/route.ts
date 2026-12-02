import { apiError } from "@/lib/api";
import { getBatch } from "@/lib/eval/batches";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try { return Response.json({ batch: await getBatch((await context.params).id) }); } catch(error) { return apiError(error); }
}
