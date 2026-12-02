# Agent 主链路验收

日期：2026-11-30（Asia/Shanghai）。本段为增量实现，保留原有注册中心、存储层、运营总览和视觉基线。

## 用户要求的八项验收

| 项目 | 实测结果 |
| --- | --- |
| 正常推荐 | fixture 生成 Plan，真实 query_products，生成回复，risk-check ALLOW，执行评分 100；完整 Trace 持久化 |
| 价格问题 | “3袋每日混合坚果多少钱？”调用 query_products、calculate_price，结果 119.7 元；Trace 保存输入数量和价格输出 |
| 订单/物流 | SO20261130001 调用 query_orders、query_logistics，回复包含上海物流节点 |
| 中奖诈骗 | 识别高风险输入，风险检查允许安全提醒发送；回复包含不转账、不提供敏感信息、不承诺兑奖、官方核验 |
| 禁用必需 Skill | 停用 risk-check 后 Plan Validator 阻断，不执行正常回复生成，不冒充成功 |
| 人为 Tool 错误 | 临时把坚果库存改为 1 后询价 3 袋；calculate_price 步骤为 ERROR，错误码 INSUFFICIENT_STOCK，RunRecord 为 ERROR；恢复库存后重试成功 |
| 刷新详情 | GET 再次读取与最终 SSE 记录一致；浏览器进入详情并刷新后回复、风险结果和 10 个步骤仍在 |
| 静态检查与构建 | typecheck、lint、build 均退出 0 |

## 最终命令与退出码

| 命令 | 退出码 |
| --- | --- |
| pnpm typecheck | 0 |
| pnpm lint | 0 |
| pnpm validate | 0 |
| pnpm build | 0 |
| pnpm test:agent | 0 |
| pnpm test:agent --production | 0 |
| pnpm test:smoke --production | 0 |
| pnpm test:store | 0 |

最后一次源代码变更（历史数量不覆盖最新数量）之后，重新执行了 validate、build 和生产模式 Agent 完整验收，均退出 0。

## 额外覆盖与修复

- Coze SDK 与 OpenAI 兼容适配器通过本地模拟服务的传输测试；未配置真实密钥时返回 PROVIDER_CONFIG_MISSING，记录中仍保留用户选择的真实 Provider，不静默降级。
- Planner JSON 无效时生成安全降级计划，缺失必需能力则阻断；漏选价格工具产生 PRICE_TOOL_MISSING。
- Skill 超时明确记录 STEP_TIMEOUT；风险 JSON 无效时不发送候选业务回复。
- 即使模拟风险模型返回 ALLOW，独立规则仍阻断危险转账指令、无关否定词绕过和错误的“1元”报价。
- 修复价格证据混淆：商品查询 total 是条数，不能作为金额证据；模型生成的 Skill 内容也不能冒充真实 Tool 价格证据。
- 多轮对话中优先使用最新消息里的商品、订单号和数量，避免历史“1袋”覆盖本轮“3袋”。
- SSE 包含开始、计划、运行中步骤、完成步骤、回复、错误和完成事件；评分完成前状态保持 RUNNING。
- 分页、重试、幂等接管、标注、解释 API 均执行测试。Eval 生成真实运行，再依据执行评分与预期内容形成报告。
- 64 个并发存储更新、120 次交错读取、失败 rename、锁恢复和临时文件清理再次通过。

## 浏览器验证

使用生产服务 5001 端口检查工作台：选择价格样例、运行、观察加载状态与最终结果、进入详情并刷新。显示 119.7 元、calculate_price、risk-check、10 步 Trace 和 100/100 执行评分。浏览器控制台未发现 error/warn。该条价格演示记录保留在项目数据中；其他自动测试全部使用临时数据副本。验收后已停止本次生产服务。

## 证据与限制

- 完整实际 RunRecord 样本：`artifacts/agent-acceptance-runs.json`。
- Provider、业务与存储服务日志：`artifacts/*-server.log`。
- 真实模型效果未验收：没有外部服务密钥，Coze/OpenAI 只完成 SDK/HTTP 模拟传输验收。确定性规则不是完备语义安全证明。
- Coze SDK 的 maxTokens/取消限制、单进程 JSON 边界和 API 配置见 `AGENT_PIPELINE.md`。
