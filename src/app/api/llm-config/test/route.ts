import { z } from "zod";
import { apiError, parseBody } from "@/lib/api";
import { testModel } from "@/lib/admin/models";
import { providerNameSchema } from "@/lib/agent/contracts";
export const runtime = "nodejs";
export async function POST(request: Request) {
  const started = performance.now();
  try { const { provider } = await parseBody(request, z.strictObject({ provider: providerNameSchema.optional() })); return Response.json(await testModel(provider)); }
  catch (e) { const response = apiError(e); return Response.json({ ...await response.json(), status: "ERROR", durationMs: Math.max(1, Math.round(performance.now() - started)) }, { status: response.status }); }
}
