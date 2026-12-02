// Shared streaming decoder: handles split UTF-8, CRLF, multiple data lines and EOF.
export async function readSSE(response: Response, receive: (event: { type: string; data: unknown }) => void) {
  if (!response.ok) { const body = await response.json().catch(() => ({})); throw new Error(body.error || `请求失败 HTTP ${response.status}`); }
  if (!response.body) throw new Error("浏览器未提供流式响应。");
  const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffer = "";
  const frame = (value: string) => {
    const lines = value.split(/\r?\n/); const type = lines.find((l) => l.startsWith("event:"))?.slice(6).trim() ?? "message";
    const data = lines.filter((l) => l.startsWith("data:")).map((l) => l.slice(5).replace(/^ /, "")).join("\n");
    if (data) receive({ type, data: JSON.parse(data) });
  };
  try {
    while (true) {
      const { done, value } = await reader.read(); buffer += decoder.decode(value, { stream: !done });
      const frames = buffer.split(/\r?\n\r?\n/); buffer = frames.pop() ?? ""; frames.forEach(frame);
      if (done) break;
    }
    if (buffer.trim()) frame(buffer);
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
}
