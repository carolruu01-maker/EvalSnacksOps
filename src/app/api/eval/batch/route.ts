import { apiError } from "@/lib/api";
import { listBatches } from "@/lib/eval/batches";
export const dynamic = "force-dynamic";
export async function GET() { try { return Response.json({ batches: await listBatches() }); } catch(error) { return apiError(error); } }
