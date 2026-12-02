import { z } from "zod";
import { readFile } from "node:fs/promises";
import { getSkill, hashSkill, safeSkillFile } from "@/lib/registry/skills";
import { listTools } from "@/lib/registry/tools";
import { apiError, parseBody } from "@/lib/api";
export const runtime = "nodejs";
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await parseBody(request, z.strictObject({}));
    const skill = await getSkill((await context.params).id);
    const tools = await listTools(true);
    const text = await readFile(await safeSkillFile(skill.id, skill.filePath), "utf8");
    const missing = skill.requiredTools.filter((id) => !tools.some((t) => t.id === id));
    const checks = [{ name: "启用状态", passed: skill.enabled, detail: skill.enabled ? "已启用" : "已停用" }, { name: "文件与注册正文一致", passed: text === skill.systemPrompt, detail: skill.filePath }, { name: "依赖工具就绪", passed: missing.length === 0, detail: missing.length ? missing.join("、") : `${skill.requiredTools.length} 个工具就绪` }];
    return Response.json({ passed: checks.every((c) => c.passed), checks, hash: hashSkill(skill), mode: "配置完整性测试，不调用外部模型" });
  } catch (e) { return apiError(e); }
}
