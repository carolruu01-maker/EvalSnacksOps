import { getStore } from "@/lib/store";
import { runEvaluation } from "@/lib/services/eval";
import { apiError, requireSameOrigin } from "@/lib/api";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() { try { return Response.json(await getStore().read("eval_batches")); } catch (e) { return apiError(e); } }
export async function POST(request: Request) { try { requireSameOrigin(request); return Response.json(await runEvaluation(), { status: 201 }); } catch (e) { return apiError(e); } }
