import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { lstat, realpath } from "node:fs/promises";
import { join } from "node:path";
import { diffLines } from "diff";
import { z } from "zod";
import { getStore, projectRoot } from "@/lib/store";
import { withFileLock } from "@/lib/store/mutex";
import { atomicWriteText } from "@/lib/store/atomic";
import { registryId, skillEditSchema, type Skill, type SkillVersion } from "@/lib/registry/schemas";
import { RegistryError } from "@/lib/registry/errors";

// Sorted JSON gives the same SHA-256 across key order / reloads. Operational
// updatedAt is included so even an enable/disable edit participates in CAS.
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b, "en")).map(([key, v]) => `${JSON.stringify(key)}:${canonical(v)}`).join(",")}}`;
  return JSON.stringify(value);
}
export function hashSkill(skill: Skill) { return createHash("sha256").update(canonical(skill)).digest("hex"); }

export async function safeSkillFile(id: string, filePath: string) {
  registryId.parse(id);
  const expected = `skills/${id}.md`;
  if (filePath !== expected) throw new RegistryError(400, "UNSAFE_PATH", "文件路径必须匹配注册的 Skill，禁止路径穿越。");
  const root = await realpath(projectRoot());
  const directory = join(root, "skills");
  if (await realpath(directory) !== directory) throw new RegistryError(400, "UNSAFE_PATH", "Skill 目录不能是符号链接。");
  const path = join(directory, `${id}.md`);
  const stat = await lstat(path).catch((error: NodeJS.ErrnoException) => { if (error.code !== "ENOENT") throw error; return null; });
  if (stat && (!stat.isFile() || stat.isSymbolicLink())) throw new RegistryError(400, "UNSAFE_PATH", "Skill 文件不能是符号链接或目录。");
  return path;
}

export async function listSkills(enabledOnly = false) {
  const skills = await getStore().read("skills");
  return skills.filter((s) => !enabledOnly || s.enabled).map((skill) => ({ ...skill, hash: hashSkill(skill) }));
}
export async function getSkill(id: string) {
  registryId.parse(id);
  const skill = (await getStore().read("skills")).find((s) => s.id === id);
  if (!skill) throw new RegistryError(404, "SKILL_NOT_FOUND", "Skill 不存在。");
  return skill;
}
async function snapshot(skill: Skill, changeNote: string, kind: SkillVersion["kind"]) {
  const version: SkillVersion = { id: randomUUID(), skillId: skill.id, version: skill.version, createdAt: new Date().toISOString(), changeNote, hash: hashSkill(skill), kind, snapshot: structuredClone(skill) };
  await getStore().update("skill-versions", (versions) => [version, ...versions]);
  return version;
}
function assertFresh(skill: Skill, expectedHash: string) {
  if (hashSkill(skill) !== expectedHash) throw new RegistryError(409, "STALE_SKILL", "Skill 已被其他操作修改，请刷新后重新编辑。");
}
async function commitSkill(old: Skill, next: Skill, changeNote: string) {
  const path = await safeSkillFile(old.id, old.filePath);
  // A durable before-image is committed before touching either current copy.
  await snapshot(old, changeNote, "before-edit");
  await atomicWriteText(path, next.systemPrompt);
  try { await getStore().update("skills", (skills) => skills.map((s) => s.id === next.id ? next : s)); }
  catch (error) { await atomicWriteText(path, old.systemPrompt); throw error; }
  return { ...next, hash: hashSkill(next) };
}
function nextVersion(version: string) { const [major, minor, patch] = version.split(".").map(Number); return `${major}.${minor}.${patch + 1}`; }
export async function updateSkill(id: string, payload: z.infer<typeof skillEditSchema>) {
  const input = skillEditSchema.parse(payload);
  return withFileLock(join(await realpath(projectRoot()), ".skill-registry"), async () => {
    const old = await getSkill(id); assertFresh(old, input.expectedHash);
    const tools = await getStore().read("tools");
    if (new Set(input.requiredTools).size !== input.requiredTools.length || input.requiredTools.some((id) => !tools.some((t) => t.id === id))) throw new RegistryError(400, "UNKNOWN_TOOL", "工具依赖重复或未注册。");
    const { expectedHash: _, changeNote, ...fields } = input;
    void _;
    return commitSkill(old, { ...old, ...fields, version: nextVersion(old.version), updatedAt: new Date().toISOString() }, changeNote);
  });
}
export async function toggleSkill(id: string, enabled: boolean, expectedHash: string) {
  return withFileLock(join(await realpath(projectRoot()), ".skill-registry"), async () => {
    const old = await getSkill(id); assertFresh(old, expectedHash);
    if (old.enabled === enabled) return { ...old, hash: hashSkill(old) };
    return commitSkill(old, { ...old, enabled, version: nextVersion(old.version), updatedAt: new Date().toISOString() }, enabled ? "启用 Skill" : "停用 Skill");
  });
}
export async function saveSkillVersion(id: string, changeNote: string, expectedHash: string) {
  return withFileLock(join(await realpath(projectRoot()), ".skill-registry"), async () => {
    const skill = await getSkill(id); assertFresh(skill, expectedHash);
    return snapshot(skill, changeNote, "manual");
  });
}
export async function listSkillVersions(id: string) { await getSkill(id); return (await getStore().read("skill-versions")).filter((v) => v.skillId === id); }
export async function skillDiff(id: string, fromId: string, toId?: string) {
  const versions = await listSkillVersions(id);
  const from = versions.find((v) => v.id === fromId);
  const to = toId ? versions.find((v) => v.id === toId)?.snapshot : await getSkill(id);
  if (!from || !to) throw new RegistryError(404, "VERSION_NOT_FOUND", "版本不存在或不属于当前 Skill。");
  const render = (s: Skill) => { const { systemPrompt, ...metadata } = s; return JSON.stringify(metadata, null, 2) + "\n\n--- system prompt ---\n" + systemPrompt; };
  const changes = diffLines(render(from.snapshot), render(to));
  return { from: from.id, to: toId || "current", changes: changes.map((change) => ({ value: change.value, kind: change.added ? "added" : change.removed ? "removed" : "unchanged" })) };
}
