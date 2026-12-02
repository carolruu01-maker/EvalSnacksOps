import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { withServer, root } from "./test-server.mjs";
await withServer("ops-ui", async ({ base, request }) => {
  const run = await request("/api/runs", { input: "推荐一款原味坚果" }, { status: 201 });
  const browser = await chromium.launch({ ...(process.platform === "darwin" ? { executablePath: process.env.PLAYWRIGHT_CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" } : {}) });
  try {
    const page = await browser.newPage(); const errors = []; page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base + `/ops?runId=${run.id}`);
    await page.getByRole("heading", { name: "评分与人工评估", exact: true }).waitFor();
    assert.equal(await page.getByLabel("运行 ID", { exact: true }).inputValue(), run.id);
    await page.getByLabel("评价 / 标注备注", { exact: true }).fill("浏览器运营低分样本");
    const rateResponse = page.waitForResponse((r) => r.url().endsWith("/api/ratings") && r.request().method() === "POST");
    await page.getByRole("button", { name: "保存评分", exact: true }).click(); assert.equal((await rateResponse).status(), 201);
    await page.getByRole("button", { name: "保存标注", exact: true }).waitFor();
    const annotationResponse = page.waitForResponse((r) => r.url().endsWith("/api/annotations") && r.request().method() === "POST");
    await page.getByRole("button", { name: "保存标注", exact: true }).click(); const annotation = await (await annotationResponse).json();
    assert(annotation.id); await page.reload(); await page.getByRole("heading", { name: "数据标注与审核" }).waitFor();
    const downloadPromise = page.waitForEvent("download"); await page.getByRole("link", { name: "导出 JSON 标注" }).click();
    const download = await downloadPromise; const exported = JSON.parse(await readFile(await download.path(), "utf8"));
    assert(exported.annotations.some((a) => a.id === annotation.id && a.question === run.question));
    await page.getByRole("button", { name: "改进建议与记录", exact: true }).click();
    const article = page.locator("article").filter({ has: page.getByRole("heading", { name: "商品推荐 · Skill 改进", exact: true }) });
    const before = await request("/api/skills/response-generator");
    await article.getByRole("button", { name: "生成 Prompt 草案", exact: true }).click();
    await article.getByText("+ 新增", { exact: false }).waitFor();
    assert.equal((await request("/api/skills/response-generator")).hash, before.hash);
    await article.getByRole("checkbox").check();
    await article.getByRole("button", { name: "确认应用 Prompt", exact: true }).click();
    await article.getByText("已应用并保存修改前快照，可到“版本与 A/B”回滚。", { exact: true }).waitFor();
    const versions = await request("/api/skills/response-generator/versions"); const backup = versions.find((v) => v.hash === before.hash && v.changeNote.startsWith("运营草案")); assert(backup);
    await page.getByRole("button", { name: "版本与 A/B", exact: true }).click();
    await page.getByLabel("目标历史版本", { exact: false }).selectOption(backup.id);
    await page.getByRole("checkbox", { name: "确认回滚至此快照" }).check();
    const rollbackResponse = page.waitForResponse((r) => r.url().endsWith("/api/skills/rollback"));
    await page.getByRole("button", { name: "确认回滚", exact: true }).click(); assert.equal((await rollbackResponse).status(), 200);
    assert.equal((await request("/api/skills/response-generator")).systemPrompt, before.systemPrompt);
    await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 10000 });
    const shots = join(root, "artifacts/ops-ui"); await mkdir(shots, { recursive: true });
    for (const [width, height] of [[1280, 720], [1440, 900], [390, 844]]) {
      await page.setViewportSize({ width, height });
      for (const [i, name] of ["运行监控", "评分与人工标注", "改进建议与记录", "版本与 A/B"].entries()) {
        await page.getByRole("button", { name, exact: true }).click();
        await expect(page.getByRole("button", { name, exact: true })).toHaveAttribute("aria-pressed", "true");
        await page.waitForLoadState("networkidle");
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${width} ${name} overflow`);
        const clipped = await page.locator("main button").evaluateAll((buttons) => buttons.filter((b) => b.checkVisibility() && b.getBoundingClientRect().width && b.scrollWidth > b.clientWidth + 2).map((b) => b.textContent));
        assert.deepEqual(clipped, [], `${width} ${name} clipped buttons`);
        await page.screenshot({ path: join(shots, `${width}-${i}.png`), fullPage: true, animations: "disabled" });
      }
    }
    await page.route("**/api/ops", (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "模拟运营读取失败" }) }));
    await page.goto(base + "/ops"); await page.getByText("模拟运营读取失败", { exact: true }).waitFor();
    assert(await page.getByRole("heading", { name: "运营中心", exact: true }).isVisible());
    await page.unroute("**/api/ops"); await page.getByRole("button", { name: "重试读取", exact: true }).click();
    await page.getByRole("heading", { name: "风险等级分布", exact: true }).waitFor();
    assert.deepEqual(errors, []);
    console.log("PASS ops UI: rating, annotation reload/download, draft no mutation, confirmed apply/rollback, 3 viewports × 4 tabs, network failure and retry");
  } finally { await browser.close(); }
}, { production: true, env: { LLM_PROVIDER: "snacks-room-fixture" } });
