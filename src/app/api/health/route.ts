import { getStore } from "@/lib/store";
import { schemas, type Collection } from "@/lib/types";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function GET() {
  try {
    const keys = Object.keys(schemas) as Collection[];
    await Promise.all(keys.map((key) => getStore().read(key)));
    return Response.json({ status: "ok", collections: keys.length, mode: (await getStore().read("llm-config")).provider });
  } catch { return Response.json({ status: "error", error: "数据健康检查未通过" }, { status: 503 }); }
}
