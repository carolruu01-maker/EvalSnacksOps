import type { AgentErrorData } from "./contracts";
import { RegistryError } from "@/lib/registry/errors";
import { z } from "zod";
export class AgentError extends Error {
  constructor(public code: string, message: string, public retryable = false, public details?: string[]) { super(message); this.name = "AgentError"; }
}
export function publicError(error: unknown): AgentErrorData {
  if (error instanceof AgentError) return { code: error.code, message: error.message, retryable: error.retryable, ...(error.details ? { details: error.details } : {}) };
  if (error instanceof RegistryError) return { code: error.code, message: error.message, retryable: false };
  if (error instanceof z.ZodError) return { code: "SCHEMA_INVALID", message: "执行数据不符合结构要求，请检查输入或模型输出。", retryable: false, details: error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) };
  return { code: "EXECUTION_ERROR", message: "执行失败，请检查服务端数据和 Provider 配置后重试。", retryable: true };
}
export async function withTimeout<T>(operation: (signal: AbortSignal) => Promise<T>, timeoutMs: number, label: string): Promise<T> {
  const controller = new AbortController(); let timer: ReturnType<typeof setTimeout>;
  try {
    return await Promise.race([operation(controller.signal), new Promise<never>((_, reject) => { timer = setTimeout(() => { reject(new AgentError("STEP_TIMEOUT", `${label}超过 ${timeoutMs}ms，已停止等待，请重试。`, true)); controller.abort(); }, timeoutMs); })]);
  } finally { clearTimeout(timer!); }
}
