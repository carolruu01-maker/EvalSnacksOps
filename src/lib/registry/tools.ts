import "server-only";
import { z } from "zod";
import { getStore } from "@/lib/store";
import { registryId } from "@/lib/registry/schemas";
import { definitions, type ToolId } from "@/lib/tools/definitions";
import { RegistryError } from "@/lib/registry/errors";
export async function listTools(enabledOnly = false) {
  const tools = await getStore().read("tools");
  return tools.filter((t) => !enabledOnly || t.enabled).map((tool) => {
    const impl = definitions[tool.id as ToolId];
    if (!Object.hasOwn(definitions, tool.id) || !impl) throw new RegistryError(500, "MISSING_IMPLEMENTATION", `工具 ${tool.id} 尚未实现。`);
    // Zod adds non-JSON methods to generated schemas; RSC props must be plain data.
    const inputSchema = JSON.parse(JSON.stringify(z.toJSONSchema(impl.input))) as Record<string, unknown>;
    const outputSchema = JSON.parse(JSON.stringify(z.toJSONSchema(impl.output))) as Record<string, unknown>;
    return { ...tool, inputSchema, outputSchema };
  });
}
export async function toggleTool(id: string, enabled: boolean) {
  registryId.parse(id);
  const tools = await getStore().update("tools", (tools) => {
    if (!tools.some((t) => t.id === id)) throw new RegistryError(404, "TOOL_NOT_FOUND", "Tool 不存在。");
    return tools.map((t) => t.id === id ? { ...t, enabled } : t);
  });
  return tools.find((t) => t.id === id)!;
}
export async function executeTool<K extends ToolId>(id: K, input: unknown): Promise<z.infer<(typeof definitions)[K]["output"]>> {
  registryId.parse(id);
  const tool = (await getStore().read("tools")).find((t) => t.id === id);
  if (!tool || !Object.hasOwn(definitions, id)) throw new RegistryError(404, "TOOL_NOT_FOUND", "Tool 未注册或未实现。");
  if (!tool.enabled) throw new RegistryError(409, "TOOL_DISABLED", "Tool 已停用，不能执行。");
  const result = await definitions[id].execute(input);
  return result as z.infer<(typeof definitions)[K]["output"]>;
}
