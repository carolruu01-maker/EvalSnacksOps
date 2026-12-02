import "server-only";
import { z } from "zod";
import { AgentError, publicError } from "@/lib/agent/errors";
import { StoreError } from "@/lib/store";
import { RegistryError } from "@/lib/registry/errors";

export function requireSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) throw new Error("ORIGIN_REJECTED");
}
export async function parseBody<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  requireSameOrigin(request);
  const text = await request.text();
  if (text.length > 65_536) throw new Error("PAYLOAD_TOO_LARGE");
  return schema.parse(JSON.parse(text));
}
export function apiError(error: unknown) {
  if (error instanceof AgentError) return Response.json({ error: error.message, ...publicError(error) }, { status: 422 });
  if (error instanceof RegistryError) return Response.json({ error: error.message, code: error.code }, { status: error.status });
  if (error instanceof z.ZodError || error instanceof SyntaxError) return Response.json({ error: "请求格式不正确，请检查输入。" }, { status: 400 });
  if (error instanceof Error && error.message === "PAYLOAD_TOO_LARGE") return Response.json({ error: "请求内容过长。" }, { status: 413 });
  if (error instanceof Error && error.message === "ORIGIN_REJECTED") return Response.json({ error: "请求来源不受支持。" }, { status: 403 });
  console.error("[SnackOps API]", error);
  return Response.json({ error: error instanceof StoreError ? "数据暂不可用，请检查服务端数据文件后重试。" : "操作未完成，请检查服务端配置后重试。" }, { status: 500 });
}
