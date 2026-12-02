import { after } from "next/server";
import { parseBody, apiError } from "@/lib/api";
import { batchRequestSchema } from "@/lib/eval/batch-contracts";
import { createBatch, executeBatch, InvalidCaseIdsError } from "@/lib/eval/batches";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  try { const batch = await createBatch(await parseBody(request, batchRequestSchema)); after(() => executeBatch(batch.id)); return Response.json({ batchId: batch.id }, { status: 202 }); }
  catch (error) { if (error instanceof InvalidCaseIdsError) return Response.json({ error: error.message, code: error.code, invalidIds: error.invalidIds }, { status: 400 }); return apiError(error); }
}
