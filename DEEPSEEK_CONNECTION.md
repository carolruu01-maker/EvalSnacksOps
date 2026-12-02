# DeepSeek Flash 接入记录

日期：2026-12-02。

当前配置为 `openai-compatible` / `deepseek-flash`，地址 `https://api.deepseek.com`。密钥仅保存在 Git 忽略的 `.env.local`，文件权限为 0600。管理页 `/models` 可查看配置状态、测试连接和切换 Provider。

## 修改

- `src/lib/llm/provider.ts`：仅对官方 DeepSeek 主机发送关闭思考模式参数，避免默认思考导致 Planner 超时。
- `src/lib/agent/planner.ts`：明确所选能力与执行步骤对应关系、严格工具输入 schema 和商品子串搜索语义。
- `scripts/test-server.mjs`：显式测试 Provider 使用独立初始配置，不继承运营配置；复制测试数据时排除运行锁。
- `README.md`：补充 DeepSeek 配置说明。
- `data/llm-config.json`：持久化当前 Provider 和模型；不含密钥。

## 实际验证

- `pnpm validate`：退出码 0（typecheck、lint）。
- `pnpm build`：退出码 0。
- `pnpm test:agent --production`：退出码 0，fixture 与 OpenAI-compatible/Coze 模拟传输回归通过。
- `node /private/tmp/snackops_activate_deepseek.mjs`：退出码 0，真实 API 连接成功，真实 Agent 完整运行成功。该脚本为本机临时验证工具，不是仓库依赖。
- 真实问题：推荐一款原味坚果。
- Run ID：`333813c5-d787-4b38-be9c-33607fdcbece`。
- 完整运行耗时 13401ms，状态 SUCCESS，风险 ALLOW。
- 已执行 Planner、Validator、need-extraction、query_products、calculate_price、recommendation-decision、recommendation-reason、response-generator、risk-check、评分报告。
- 对 `src`、`public` 和 `.next/static` 扫描本次实际密钥，匹配数 0；`git check-ignore .env.local` 确认忽略。

先前真实验证曾出现 Planner 超时、计划步骤缺失、工具参数不合规和搜索无结果，均记录为 ERROR/BLOCKED，没有伪装成功。调整后上述完整运行通过。测试曾受运营配置以及复制运行锁影响而失败，隔离修复后回归通过。

本次未执行浏览器人工验证，也未声称所有真实模型输入均稳定通过；后续模型仍可能生成非法计划，现有校验与错误记录继续生效。

启动：`pnpm dev`（默认 5000 端口）；已运行服务需重启以加载环境变量。可在 `/models` 明确切换回 `snacks-room-fixture`。不要把 `.env.local` 上传到仓库。
