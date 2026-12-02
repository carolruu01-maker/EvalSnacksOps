import { apiError } from "@/lib/api";
import { getBatch } from "@/lib/eval/batches";
import { compareBatches } from "@/lib/eval/batch-contracts";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try { const query = new URL(request.url).searchParams; const [a,b] = await Promise.all([getBatch(query.get("before") ?? ""), getBatch(query.get("after") ?? "")]); return Response.json(compareBatches(a,b)); } catch(error) { return apiError(error); }
}
