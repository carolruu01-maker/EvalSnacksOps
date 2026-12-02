import assert from "node:assert/strict";
import { readFile, readdir, unlink, symlink } from "node:fs/promises";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { withServer, root } from "./test-server.mjs";
export async function reset(temporary) {
  const child=spawn("pnpm",["snacks-room:reset"],{cwd:root,env:{...process.env,SNACKOPS_PROJECT_ROOT:temporary,SNACKOPS_DATA_DIR:join(temporary,"data")},stdio:["ignore","pipe","pipe"]});
  let output="";child.stdout.on("data",s=>output+=s);child.stderr.on("data",s=>output+=s); const code=await new Promise((r,j)=>{child.on("error",j);child.on("exit",r);}); return {code,output};
}
if (process.argv[1]?.endsWith("verify-reset.mjs")) await withServer("reset",async({request,temporary,stop,restart})=>{
  const immutable=["products","orders","users","activities","coupons","logistics","return-policies","faq","handoff-rules","tickets","runs"];
  const original=await Promise.all(immutable.map(n=>readFile(join(temporary,"data",`${n}.json`),"utf8")));
  const locked=await reset(temporary);assert.equal(locked.code,1);assert(locked.output.includes("SNACKOPS_BUSY"),locked.output);
  await request("/api/eval/cases",{name:"待重置用例",question:"推荐坚果"},{status:201});
  await stop();const first=await reset(temporary);assert.equal(first.code,0,first.output);
  const files=(await readdir(join(root,"scripts/reset-seed"))).filter(n=>n.endsWith(".json"));
  const snapshot=await Promise.all(files.map(n=>readFile(join(temporary,"data",n),"utf8")));
  const second=await reset(temporary);assert.equal(second.code,0,second.output);
  assert.deepEqual(await Promise.all(files.map(n=>readFile(join(temporary,"data",n),"utf8"))),snapshot);
  assert.deepEqual(await Promise.all(immutable.map(n=>readFile(join(temporary,"data",`${n}.json`),"utf8"))),original);
  const skillPath=join(temporary,"skills/risk-check.md"), skillText=await readFile(skillPath,"utf8");
  const skills=JSON.parse(await readFile(join(temporary,"data/skills.json"),"utf8"));assert.equal(skillText,skills.find(s=>s.id==="risk-check").systemPrompt);
  await unlink(skillPath);await symlink(join(temporary,"data/products.json"),skillPath);
  const blocked=await reset(temporary);assert.equal(blocked.code,1);assert(blocked.output.includes("非普通目标文件"));
  assert.deepEqual(await Promise.all(files.map(n=>readFile(join(temporary,"data",n),"utf8"))),snapshot,"preflight failure must not partially reset");
  await unlink(skillPath);const recover=await reset(temporary);assert.equal(recover.code,0,recover.output);
  assert(!(await readdir(join(temporary,"data"))).some(n=>n.endsWith(".tmp")));
  await restart();const state=await request("/api/eval");assert.equal(state.cases.length,15);assert(!state.cases.some(c=>c.name==="待重置用例"));
  assert.equal((await request("/api/llm-config")).active.name,"snacks-room-fixture");
  await request("/api/reset",{}, {status:404}); await request("/api/snacks-room/reset",{}, {status:404});
  console.log("PASS reset: live-server refusal, two identical resets, business + Run bytes preserved, Skill body sync, symlink preflight refusal, atomic temp cleanup, restart/API state, no reset HTTP route");
},{production:true,env:{LLM_PROVIDER:"snacks-room-fixture"}});
