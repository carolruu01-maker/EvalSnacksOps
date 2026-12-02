import "server-only";
import { z } from "zod";
import { getSkill, hashSkill, listSkillVersions, updateSkill } from "@/lib/registry/skills";
import { RegistryError } from "@/lib/registry/errors";
import { getStore } from "@/lib/store";
import { randomUUID } from "node:crypto";
import { abInput, abReviewInput, abTestSchema } from "./contracts";
import { runSnapshot } from "./feedback";
export const rollbackInput = z.strictObject({ skillId: z.string(), versionId: z.string(), expectedHash: z.string(), confirmed: z.literal(true) });
export async function rollbackSkill(input: unknown) {
  const value = rollbackInput.parse(input); const current = await getSkill(value.skillId);
  const version = (await listSkillVersions(value.skillId)).find((v) => v.id === value.versionId);
  if (!version) throw new RegistryError(404, "VERSION_NOT_FOUND", "目标快照不存在或不属于该 Skill。");
  const s = version.snapshot;
  // Reuse registry CAS and its durable before-edit snapshot; never rewind version numbers.
  return updateSkill(current.id, { name: s.name, description: s.description, model: s.model, temperature: s.temperature, maxTokens: s.maxTokens, requiredTools: s.requiredTools, systemPrompt: s.systemPrompt, expectedHash: value.expectedHash, changeNote: `运营回滚至快照 ${version.id}（v${version.version}）` });
}
export async function createAB(input: unknown) {
  const value = abInput.parse(input); const skill = await getSkill(value.skillId); const versions = await listSkillVersions(skill.id);
  const get = (id: string) => id === "current" ? { id: `current:${hashSkill(skill)}`, prompt: skill.systemPrompt } : (() => { const v = versions.find((v) => v.id === id); if (!v) throw new RegistryError(404, "VERSION_NOT_FOUND", "A/B 快照不存在或不属于该 Skill。"); return { id: v.id, prompt: v.snapshot.systemPrompt }; })();
  const a = get(value.versionA), b = get(value.versionB);
  if (a.prompt === b.prompt) throw new RegistryError(400, "IDENTICAL_VARIANTS", "两个 Prompt 正文相同，请选择不同版本。");
  const row = abTestSchema.parse({ ...value, id: randomUUID(), status: "draft", variantA: a.id, variantB: b.id, promptA: a.prompt, promptB: b.prompt, createdAt: new Date().toISOString() });
  await getStore().update("ab-tests", (rows) => [row, ...rows]); return row;
}
export async function reviewAB(input: unknown) {
  const value = abReviewInput.parse(input); const snapshot = await runSnapshot(value.runId);
  const review = { ...value, id: randomUUID(), question: snapshot.question, createdAt: new Date().toISOString() };
  const rows = await getStore().update("ab-tests", (rows) => {
    const row = rows.find((r) => r.id === value.id);
    if (!row?.promptA || !row.promptB) throw new RegistryError(409, "AB_NOT_READY", "请先创建包含完整版本正文的 A/B 实验。");
    return rows.map((r) => r.id === value.id ? { ...r, status: "completed", reviews: [...r.reviews, review] } : r);
  }); return rows.find((r) => r.id === value.id)!;
}
