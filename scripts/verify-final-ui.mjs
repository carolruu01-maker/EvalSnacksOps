import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { withServer, root } from "./test-server.mjs";
import { reset } from "./verify-reset.mjs";
await withServer("final-ui",async({base,request,temporary,stop,restart})=>{
  const browser=await chromium.launch({...process.platform==="darwin"?{executablePath:process.env.PLAYWRIGHT_CHROME_PATH||"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"}:{}});
  const report=[];const shots=join(root,"artifacts/final-ui");await mkdir(shots,{recursive:true});
  try {
    const page=await browser.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));
    for(const [width,height] of [[1280,720],[1440,900],[390,844]]) {
      await page.setViewportSize({width,height});
      async function visit(path) { const response=await page.goto(base+path);assert.equal(response.status(),200,path);await page.locator("main h1").waitFor();assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${width} ${path} overflow`); }
      await visit("/");await page.getByPlaceholder("例如：3袋每日混合坚果多少钱？").fill("推荐一款原味坚果");
      await page.getByRole("button",{name:"运行",exact:true}).click();const details=page.getByRole("link",{name:"查看完整详情与操作",exact:true});await details.waitFor();
      const runPath=await details.getAttribute("href");await page.getByRole("heading",{name:"执行 Trace",exact:true}).waitFor();
      await details.click();await page.getByRole("heading",{name:"执行 Trace",exact:true}).waitFor();assert((await request("/api"+runPath)).steps.length>0);
      await visit("/demo");await page.getByPlaceholder("例如：3袋每日混合坚果多少钱？").fill("推荐一款原味坚果");await page.getByRole("button",{name:"运行",exact:true}).click();await page.getByRole("link",{name:"查看完整详情与操作",exact:true}).waitFor();
      await visit("/skills");await visit("/skills/risk-check");const prompt=await page.getByLabel("System prompt").inputValue();
      await page.getByLabel("System prompt").fill(prompt+`\n最终验收 ${width}：核验真实证据。`);await page.getByLabel("变更说明").fill(`最终验收 ${width}`);await page.getByRole("button",{name:"保存修改",exact:true}).click();await page.getByText(/已保存 v.*修改前快照已保留/).waitFor();await page.reload();assert((await page.getByLabel("System prompt").inputValue()).includes(`最终验收 ${width}`));
      assert((await request("/api/skills/risk-check/versions")).some(v=>v.kind==="before-edit"&&v.snapshot.systemPrompt===prompt));
      await visit("/tools");await page.getByText("查看 Schema 与测试工具",{exact:true}).first().click();const toolResponse=page.waitForResponse(r=>r.url().includes("/api/tools/")&&r.url().endsWith("/test"));await page.getByRole("button",{name:"运行单项测试",exact:true}).first().click();const tool=await(await toolResponse).json();assert.equal(tool.status,"SUCCESS");assert(tool.output);await page.getByText("服务端执行记录 · 输入、输出、耗时及错误").waitFor();
      await visit("/planner");const plannerPrompt=page.locator("main textarea").first();await plannerPrompt.fill((await plannerPrompt.inputValue())+`\n最终验收 ${width}`);const save=page.waitForResponse(r=>r.url().endsWith("/api/planner")&&r.request().method()==="PUT");await page.getByRole("button",{name:"保存配置",exact:true}).click();assert.equal((await save).status(),200);await page.reload();assert((await page.locator("main textarea").first().inputValue()).includes(`最终验收 ${width}`));await page.getByRole("button",{name:"预览已保存计划",exact:true}).click();await page.getByText(/校验通过 · v/).waitFor();
      await visit("/ops");await page.getByRole("link",{name:"打开评测集与批次",exact:true}).click();await page.locator("article").first().waitFor();
      const cards=page.locator("article");for(let i=0;i<3;i++)await cards.nth(i).getByRole("checkbox").check();
      await page.getByRole("button",{name:"运行所选（最多 8 条）",exact:true}).click();await expect(page.getByRole("button",{name:"新增用例",exact:true})).toBeEnabled({timeout:30000});
      const single=(await request("/api/eval")).batches;assert(single.length>=3);assert(single.slice(0,3).every(b=>b.results[0].runId&&b.results[0].actualAnswer&&b.results[0].evidence.length));
      await page.getByRole("heading",{name:/本次运行 · /}).waitFor();await page.getByText("评分证据与当时用例快照",{exact:true}).first().click();
      await visit("/models");await page.getByLabel("Provider",{exact:true}).selectOption("openai-compatible");await page.getByLabel("默认模型",{exact:true}).fill("missing-config-model");await page.getByRole("button",{name:"切换 Provider",exact:true}).click();await page.getByText("当前运行模式：真实模型模式",{exact:true}).waitFor();await page.getByRole("button",{name:"测试连接",exact:true}).click();await page.getByText(/"code": "PROVIDER_CONFIG_MISSING"/).waitFor();
      await page.getByLabel("Provider",{exact:true}).selectOption("snacks-room-fixture");await page.getByRole("button",{name:"切换 Provider",exact:true}).click();await page.getByText("当前运行模式：演示稳定模式",{exact:true}).waitFor();await page.getByRole("button",{name:"测试连接",exact:true}).click();await page.getByText(/"status": "SUCCESS"/).waitFor();
      await visit("/evals");await page.getByLabel("全部启用用例（取消后手动选择）",{exact:true}).uncheck();const checks=page.locator("fieldset input[type=checkbox]");for(let i=0;i<3;i++)await checks.nth(i).check();
      async function create(label) { await page.getByLabel("批次版本标签",{exact:true}).fill(label);const reply=page.waitForResponse(r=>r.url().endsWith("/api/eval/batch/run")&&r.status()===202);await page.getByRole("button",{name:"创建并运行批次",exact:true}).click();const {batchId}=await(await reply).json();await page.getByRole("link",{name:`${label} · ${batchId.slice(0,8)}`,exact:true}).click();await page.getByRole("heading",{name:`${label} · done`,exact:true}).waitFor();await expect(page.locator("article")).toHaveCount(3);return batchId; }
      const first=await create("baseline-v1");await visit("/evals");await page.getByLabel("回归基线",{exact:true}).selectOption(first);const second=await create("risk-fix-v2");await visit("/evals");await page.getByLabel("对比基线",{exact:true}).selectOption(first);await page.getByLabel("对比回归",{exact:true}).selectOption(second);await page.getByRole("button",{name:"比较版本",exact:true}).click();await page.getByRole("heading",{name:"运行条件一致，可进行逐项对比",exact:true}).waitFor();
      await expect(page.locator("[data-sonner-toast]")).toHaveCount(0,{timeout:10000});await page.getByRole("heading",{name:"运行条件一致，可进行逐项对比",exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:join(shots,`${width}-comparison.png`),animations:"disabled"});
      await visit("/catalog");const products=await readFile(join(temporary,"data/products.json"),"utf8"),orders=await readFile(join(temporary,"data/orders.json"),"utf8");
      await stop();const firstReset=await reset(temporary),secondReset=await reset(temporary);assert.equal(firstReset.code,0,firstReset.output);assert.equal(secondReset.code,0,secondReset.output);await restart();
      await page.reload();assert.equal(await readFile(join(temporary,"data/products.json"),"utf8"),products);assert.equal(await readFile(join(temporary,"data/orders.json"),"utf8"),orders);
      await visit("/skills/risk-check");assert.equal(await page.getByLabel("System prompt").inputValue(),prompt);await visit("/evals");await page.getByText("暂无批次，请创建基线。",{exact:true}).waitFor();assert.equal((await request("/api/eval")).cases.length,15);assert.equal((await request("/api/eval")).batches.length,0);assert.equal((await request("/api/annotations")).length,0);
      assert.equal((await request("/api/llm-config")).active.name,"snacks-room-fixture");assert.equal((await request("/api/planner")).config.version,1);
      await visit(runPath); // Historical runs intentionally survive reset.
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      report.push({width,height,runPath,batchIds:[first,second],singleCases:3,batchCases:3,resetExitCodes:[firstReset.code,secondReset.code],status:"PASS"});console.log(`PASS final walkthrough ${width}×${height}: Agent/Trace, Demo, Skill snapshot, Tool, Planner save, Ops/Eval 3, Provider error+fixture, 2 batches/compare, offline double reset/reload`);
    }
    assert.deepEqual(errors,[]);await writeFile(join(shots,"results.json"),JSON.stringify(report,null,2));
  } finally {await browser.close();}
},{production:true,env:{LLM_PROVIDER:"snacks-room-fixture",OPENAI_API_KEY:"",OPENAI_BASE_URL:"",LLM_MODEL:"",COZE_API_TOKEN:"",COZE_CODING_API_KEY:""}});
