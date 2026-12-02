import { spawn } from "node:child_process";
import { mkdir, writeFile, readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { root } from "./test-server.mjs";
let results=[];await mkdir(join(root,"artifacts/final-core"),{recursive:true});
const commands=[
 ["pnpm","install"],["pnpm","typecheck"],["pnpm","lint"],["pnpm","test:eval-unit"],["pnpm","test:eval-batch-unit"],["pnpm","test:runtime-lock"],
 ["pnpm","build"],["pnpm","test:store"],["pnpm","test:agent","--production"],["pnpm","test:smoke","--production"],["pnpm","test:admin","--production"],["pnpm","test:provider-empty"],
 ["node","scripts/verify-model-recovery.mjs"],["pnpm","test:ops","--production"],["node","scripts/verify-ops-recovery.mjs"],
 ["pnpm","test:eval"],["pnpm","test:eval-batch"],["pnpm","test:reset"]
];
const markers={OPENAI_API_KEY:"snackops-test-secret-never-render-7e392",COZE_API_TOKEN:"snackops-build-coze-canary-f7c8",COZE_CODING_API_KEY:"snackops-build-coding-canary-b392"};
let start=0;
if(process.argv.includes("--resume")){ const previous=JSON.parse(await readFile(join(root,"artifacts/final-core/results.json"),"utf8")); await writeFile(join(root,"artifacts/final-core/previous-attempt.json"),JSON.stringify(previous,null,2)); while(start<commands.length && previous[start]?.exitCode===0 && previous[start]?.command===commands[start].join(" ")) start++; results=previous.slice(0,start); }
for(const [index,command] of commands.entries()) {
 if(index<start)continue;
 console.log(`RUN ${command.join(" ")}`);const child=spawn(command[0],command.slice(1),{cwd:root,env:{...process.env,...(command[1]==="build"?markers:{})},stdio:["ignore","pipe","pipe"]});let log="";
 child.stdout.on("data",s=>{log+=s;process.stdout.write(s);});child.stderr.on("data",s=>{log+=s;process.stderr.write(s);});
 const exitCode=await new Promise((r,j)=>{child.on("error",j);child.on("exit",r);});results.push({command:command.join(" "),exitCode});
 await writeFile(join(root,"artifacts/final-core",`${index}.log`),log);await writeFile(join(root,"artifacts/final-core/results.json"),JSON.stringify(results,null,2));
 console.log(`EXIT ${exitCode}: ${command.join(" ")}`);if(exitCode!==0){process.exitCode=1;break;}
}
if(!process.exitCode) {
 let scanned=0;async function scan(dir){for(const entry of await readdir(dir,{withFileTypes:true})){const path=join(dir,entry.name);if(entry.isDirectory())await scan(path);else{const content=await readFile(path,"utf8");for(const marker of Object.values(markers))if(content.includes(marker))throw new Error("Client bundle contains test credential");scanned++;}}}
 await scan(join(root,".next/static"));results.push({command:"scan production client assets for 3 build-time secret canaries",exitCode:0,scanned});await writeFile(join(root,"artifacts/final-core/results.json"),JSON.stringify(results,null,2));console.log(`PASS secret scan: ${scanned} client assets`);
}
