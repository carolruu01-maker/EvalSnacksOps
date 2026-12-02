"use client";
import { useState } from "react";
import { toast } from "sonner";
export function useMutation<T>() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function mutate(url: string, body?: unknown, method = "POST"): Promise<T | undefined> {
    setPending(true); setError(null);
    try {
      const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
      const value = await response.json();
      if (!response.ok) throw new Error(value.error || "请求失败");
      return value as T;
    } catch (e) { const message = e instanceof Error ? e.message : "网络异常，请重试"; setError(message); toast.error(message); }
    finally { setPending(false); }
  }
  return { mutate, pending, error };
}
