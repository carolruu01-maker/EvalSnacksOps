import { readFile, realpath, lstat } from "node:fs/promises";
import { join, dirname } from "node:path";
import { createRequire } from "node:module";
import { schemas, type Collection } from "../src/lib/types";
import { atomicWriteText } from "../src/lib/store/atomic";
import { codeRoot, locations, runtimeLock } from "./runtime-lock.mjs";
const { loadEnvConfig } = createRequire(createRequire(join(codeRoot,"package.json")).resolve("next/package.json"))("@next/env");
loadEnvConfig(codeRoot, process.env.NODE_ENV !== "production");
const targets = ["skills","skill-versions","eval_cases","eval_batches","eval_jobs","annotations","improvements","ratings","ab-tests","planner-config","tools","tools-config","llm-config"] as const satisfies readonly Collection[];
async function main() {
  const release = await runtimeLock("reset");
  try {
    const { project, data } = locations();
    // Validate the entire immutable seed and all destinations before first write.
    const values = await Promise.all(targets.map(async (key) => ({ key, value: schemas[key].parse(JSON.parse(await readFile(join(codeRoot,"scripts/reset-seed",`${key}.json`),"utf8"))) })));
    const dataRoot = await realpath(data), skillRoot = await realpath(join(project,"skills"));
    if (skillRoot !== join(await realpath(project),"skills")) throw new Error("拒绝符号链接 Skill 目录");
    const files = values.map(({key,value}) => ({ path:join(dataRoot,`${key}.json`), text:JSON.stringify(value,null,2)+"\n" }));
    const skills = schemas.skills.parse(values.find((v)=>v.key==="skills")!.value);
    for(const skill of skills) {
      if(skill.filePath !== `skills/${skill.id}.md`) throw new Error("种子 Skill 路径不安全");
      files.push({path:join(skillRoot,`${skill.id}.md`),text:skill.systemPrompt});
    }
    for(const file of files) {
      if(![dataRoot,skillRoot].includes(dirname(file.path))) throw new Error("拒绝目录外写入");
      const info = await lstat(file.path).catch((e: NodeJS.ErrnoException)=>{ if(e.code!=="ENOENT") throw e; return null; });
      if(info && !info.isFile()) throw new Error("拒绝非普通目标文件");
    }
    // Per-file atomic rename; an interrupted reset is repaired by rerunning.
    // No product/order/user/policy/logistics/FAQ/activity/coupon/ticket file is touched.
    for(const file of files) await atomicWriteText(file.path,file.text);
    console.log(JSON.stringify({status:"SUCCESS",mode:"演示稳定模式",collections:targets,files:files.length,message:"已恢复已知课堂初始状态；业务基础数据和工单保留。"}));
  } finally { await release(); }
}
main().catch((error) => { console.error(JSON.stringify({status:"ERROR",message:error instanceof Error?error.message:"重置失败"}));process.exitCode=1; });
