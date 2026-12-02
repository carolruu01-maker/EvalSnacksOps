# Agent 缺陷修复验证（2026-11-30）

本次增量修复保留现有业务数据、页面和运行链路。

| 缺陷 | 修复 | 回归证据 |
| --- | --- | --- |
| llm-config.enabled=false 仍然执行模型 | createProvider 在调用前拒绝停用配置，记录 PROVIDER_DISABLED；设置页显示启停状态 | 临时数据目录禁用配置后，RunRecord 为 ERROR，无 Planner 步骤 |
| 风险模型返回 ALLOW，但同时给出未通过的 danger 规则，仍可放行 | 合并风险结果时检查两侧危险规则，任何失败危险项都阻断 | 模拟模型返回矛盾审核结果，最终 BLOCKED |
| 生成回复允许 20000 字，历史却只允许 4000 字，导致下一轮请求失败 | 生成与 assistant 历史共享 replySchema；用户历史长度上限保持原值 | 生成超过 4000 字的回复，再通过同一 API 携带完整上下文运行成功 |

实际执行：

- 修复前 `pnpm test:agent --production`：退出码 1，复现停用配置仍返回 SUCCESS（预期 ERROR）。
- 修复后 `pnpm validate`：退出码 0（包含 typecheck、lint）。
- 修复后 `pnpm build`：退出码 0。
- 修复后 `pnpm test:agent --production`：退出码 0，包含上述三项新回归及既有 Agent 验收。

测试使用隔离数据目录；Provider 传输测试使用本地 HTTP 模拟服务和实际 Coze SDK，不代表已验证外部模型效果。
