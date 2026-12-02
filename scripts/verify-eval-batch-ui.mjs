import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { withServer, root } from "./test-server.mjs";
await withServer("eval-batch-ui", async ({ base, request }) => {
  const browser = await chromium.launch({ ...(process.platform === "darwin" ? { executablePath: process.env.PLAYWRIGHT_CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" } : {}) });
  try {
    const page = await browser.newPage(); const errors = []; page.on("pageerror",(e) => errors.push(e.message));
    await page.goto(base + "/evals"); await page.getByRole("button",{ name: "创建并运行批次",exact:true }).waitFor();
    await page.getByLabel("全部启用用例（取消后手动选择）",{exact:true}).uncheck();
    const choices = page.locator("fieldset input[type=checkbox]"); await expect(choices).not.toHaveCount(0);
    for(let i=0;i<3;i++) await choices.nth(i).check();
    const response = page.waitForResponse((r) => r.url().endsWith("/api/eval/batch/run") && r.status() === 202);
    await page.getByRole("button",{name:"创建并运行批次",exact:true}).click(); const first = await (await response).json();
    await expect(page.getByRole("button",{name:"创建并运行批次",exact:true})).toBeEnabled();
    const repeatResponse = page.waitForResponse((r) => r.url().endsWith("/api/eval/batch/run") && r.status() === 202);
    await page.getByRole("button",{name:"创建并运行批次",exact:true}).click();
    const repeated = await (await repeatResponse).json();
    assert.notEqual(repeated.batchId,first.batchId,"a confirmed second run with equal settings must get a fresh batch");
    await page.getByRole("link",{name:`baseline-v1 · ${first.batchId.slice(0,8)}`,exact:true}).click();
    await page.getByRole("heading",{name:"baseline-v1 · done",exact:true}).waitFor();
    await expect(page.locator("article")).toHaveCount(3); await page.reload(); await expect(page.locator("article")).toHaveCount(3);
    let polls=0; page.on("request",r => { if(r.url().includes(`/api/eval/batch/${first.batchId}`)) polls++; });
    await page.waitForTimeout(1300); assert.equal(polls,0,"terminal batch must stop polling");
    assert((await request(`/api/eval/batch/${first.batchId}`)).batch.caseResults.every((r) => r.runId));
    await page.goto(base+"/evals"); await page.getByLabel("回归基线",{exact:true}).selectOption(first.batchId);
    await expect(page.getByLabel("批次版本标签",{exact:true})).toHaveValue("risk-fix-v2");
    const secondResponse=page.waitForResponse((r) => r.url().endsWith("/api/eval/batch/run") && r.status()===202);
    await page.getByRole("button",{name:"创建并运行批次",exact:true}).click(); const second=await (await secondResponse).json();
    await page.getByRole("link",{name:`risk-fix-v2 · ${second.batchId.slice(0,8)}`,exact:true}).click();
    await page.getByRole("heading",{name:"risk-fix-v2 · done",exact:true}).waitFor();
    await page.goto(base+"/evals"); await page.getByLabel("对比基线",{exact:true}).selectOption(first.batchId); await page.getByLabel("对比回归",{exact:true}).selectOption(second.batchId);
    await page.getByRole("button",{name:"比较版本",exact:true}).click(); await page.getByRole("heading",{name:"运行条件一致，可进行逐项对比",exact:true}).waitFor();
    await expect(page.locator("[data-sonner-toast]")).toHaveCount(0,{timeout:10000});
    const shots=join(root,"artifacts/eval-batch-ui"); await mkdir(shots,{recursive:true});
    for(const [width,height] of [[1280,720],[1440,900],[390,844]]) { await page.setViewportSize({width,height}); await page.evaluate(()=>window.scrollTo(0,0)); assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)); await page.screenshot({path:join(shots,`${width}.png`),fullPage:false,animations:"disabled"}); await page.getByRole("heading",{name:"运行条件一致，可进行逐项对比",exact:true}).scrollIntoViewIfNeeded(); await page.screenshot({path:join(shots,`${width}-compare.png`),fullPage:false,animations:"disabled"}); }
    await page.route(`**/api/eval/batch/${second.batchId}`,route=>route.fulfill({status:503,contentType:"application/json",body:JSON.stringify({error:"模拟批次读取失败"})}));
    await page.goto(base+`/evals/batches/${second.batchId}`); await page.getByText("模拟批次读取失败",{exact:true}).waitFor();
    await page.unroute(`**/api/eval/batch/${second.batchId}`); await page.getByRole("button",{name:"重试读取批次",exact:true}).click(); await page.getByRole("heading",{name:"risk-fix-v2 · done",exact:true}).waitFor();
    assert.deepEqual(errors,[]); console.log("PASS batch UI: select 3, create/poll/terminal stop, refresh persisted report, baseline IDs reuse, comparison, 3 viewports, error/retry");
  } finally { await browser.close(); }
},{production:true,env:{LLM_PROVIDER:"snacks-room-fixture"}});
