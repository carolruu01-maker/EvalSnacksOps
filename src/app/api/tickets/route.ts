import { z } from "zod";
import { apiError, parseBody } from "@/lib/api";
import { handoff } from "@/lib/services/agent";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const { runId } = await parseBody(request, z.object({ runId: z.string().min(1).max(100) }));
    const ticket = await handoff(runId);
    return ticket ? Response.json(ticket, { status: 201 }) : Response.json({ error: "运行记录不存在。" }, { status: 404 });
  } catch (e) { return apiError(e); }
}
