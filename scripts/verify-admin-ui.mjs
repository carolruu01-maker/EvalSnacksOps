import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { withServer, root } from "./test-server.mjs";
await withServer("admin-ui", async ({ base }) => {
  const browser = await chromium.launch({ ...(process.platform === "darwin" ? { executablePath: process.env.PLAYWRIGHT_CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" } : {}) });
  try {
    const page = await browser.newPage(); const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const screenshots = join(root, "artifacts/admin-ui"); await mkdir(screenshots, { recursive: true });
    for (const [width, height] of [[1280, 720], [1440, 900], [390, 844]]) {
      await page.setViewportSize({ width, height });
      for (const route of ["/skills", "/skills/risk-check", "/tools", "/planner", "/models"]) {
        await page.goto(base + route); await page.locator("main h1").waitFor();
        await page.waitForLoadState("networkidle");
        if (route === "/tools") await page.getByText("查看 Schema 与测试工具", { exact: true }).first().click();
        const overflow = await page.evaluate(() => ({ viewport: innerWidth, content: document.documentElement.scrollWidth }));
        assert(overflow.content <= overflow.viewport + 1, `${route} overflow at ${width}: ${JSON.stringify(overflow)}`);
        const clipped = await page.locator("main button").evaluateAll((buttons) => buttons.filter((b) => b.checkVisibility() && b.getBoundingClientRect().width && b.scrollWidth > b.clientWidth + 2).map((b) => b.textContent));
        assert.deepEqual(clipped, [], `${route} clipped button text at ${width}`);
        const obstructed = await page.locator("main button").evaluateAll((buttons) => buttons.filter((b) => { const r = b.getBoundingClientRect(); if (!b.checkVisibility() || !r.width || r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth) return false; const target = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return target && !b.contains(target); }).map((b) => b.textContent));
        assert.deepEqual(obstructed, [], `${route} obstructed buttons at ${width}`);
        await page.screenshot({ path: join(screenshots, `${width}-${route.slice(1).replaceAll("/", "-")}.png`), fullPage: true });
      }
    }
    await page.goto(base + "/skills/risk-check");
    const prompt = await page.getByLabel("System prompt").inputValue();
    await page.getByLabel("System prompt").fill(prompt + "\n浏览器回归：严格核实事实。");
    await page.getByLabel("变更说明").fill("浏览器验证保存与刷新");
    await page.getByRole("button", { name: "保存修改", exact: true }).click();
    await page.getByText(/已保存 v.*修改前快照已保留/).waitFor();
    await page.reload(); assert((await page.getByLabel("System prompt").inputValue()).includes("浏览器回归"));
    await page.getByRole("button", { name: /版本与 diff/ }).click();
    await page.getByRole("button", { name: "查看 diff", exact: true }).click();
    await page.getByText("+ 新增", { exact: true }).first().waitFor();
    await page.goto(base + "/tools");
    await page.getByText("查看 Schema 与测试工具", { exact: true }).first().click();
    await page.getByRole("button", { name: "运行单项测试", exact: true }).first().click();
    await page.getByText("服务端执行记录 · 输入、输出、耗时及错误").waitFor();
    assert((await page.locator("main").innerText()).includes('"status": "SUCCESS"'));
    await page.goto(base + "/planner");
    await page.getByRole("button", { name: "预览已保存计划" }).click();
    await page.getByText(/校验通过 · v/).waitFor();
    await page.goto(base + "/models");
    await page.getByRole("button", { name: "测试连接", exact: true }).click();
    await page.getByText(/"status": "SUCCESS"/).waitFor();
    await page.getByLabel("Provider", { exact: true }).selectOption("openai-compatible");
    await page.getByLabel("默认模型", { exact: true }).fill("ui-test-model");
    await page.getByRole("button", { name: "切换 Provider", exact: true }).click();
    await page.getByText("当前运行模式：真实模型模式", { exact: true }).waitFor();
    await page.reload(); assert.equal(await page.getByLabel("Provider", { exact: true }).inputValue(), "openai-compatible");
    await page.getByRole("button", { name: "测试连接", exact: true }).click();
    await page.getByText(/"code": "PROVIDER_CONFIG_MISSING"/).waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.screenshot({ path: join(screenshots, "390-models-error.png"), fullPage: true });
    assert.deepEqual(errors, []);
    console.log("PASS UI: 3 viewports × 5 pages, no page overflow/clipped or obstructed visible buttons; Skill save/reload/diff, real Tool test, Planner preview, Provider switch/reload/structured failure");
  } finally { await browser.close(); }
}, { production: true, env: { LLM_PROVIDER: "snacks-room-fixture", OPENAI_API_KEY: "", OPENAI_BASE_URL: "", LLM_MODEL: "", COZE_API_TOKEN: "", COZE_CODING_API_KEY: "" } });
