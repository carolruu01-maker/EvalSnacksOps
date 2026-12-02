import { getStore } from "@/lib/store";
import { z } from "zod";
import { syncImprovements } from "@/lib/ops/improvements";
import { apiError, parseBody } from "@/lib/api";
import { RegistryError } from "@/lib/registry/errors";
export async function GET() { try { return Response.json(await getStore().read("improvements")); } catch(e) { return apiError(e); } }
export async function POST(request: Request) { try { await parseBody(request, z.strictObject({})); return Response.json(await syncImprovements()); } catch(e) { return apiError(e); } }
export async function PATCH(request: Request) { try { const input = await parseBody(request, z.strictObject({ id: z.string(), status: z.enum(["proposed", "in-progress", "done"]), note: z.string().trim().min(1).max(2000) })); const rows = await getStore().update("improvements", (rows) => { if (!rows.some((r) => r.id === input.id)) throw new RegistryError(404, "IMPROVEMENT_NOT_FOUND", "改进不存在。"); return rows.map((r) => r.id === input.id ? { ...r, status: input.status, history: [...r.history, { at: new Date().toISOString(), action: "status", note: input.note }] } : r); }); return Response.json(rows.find((r) => r.id === input.id)); } catch(e) { return apiError(e); } }
