# SnackOps 管理后台验收（2026-12-01）

本次增量保留首页、Demo、运行详情、已有 API、Skill 版本和业务数据。

## 已实现

- `/skills`：状态筛选、名称/描述/模型/温度/Token 上限/工具依赖；进入详情编辑 Prompt，保存前创建快照，保留版本正文、hash、changeNote 和 diff。并发编辑冲突返回 409，失败不替换旧版本。
- `/tools`：Schema、明确标记的输出结构示例、启停、真实服务端测试。每次开始测试清空旧结果；成功和失败均显示真实输入、输出、耗时、状态及错误。
- `/planner`：Prompt、版本、启用能力范围、mandatoryCapabilities、问题预览和独立校验。保存到 `data/planner-config.json`，每次保存递增版本。配置作用于预览与真实 Executor；实际 Run 的 Planner Trace 记录配置版本与 Prompt。
- `/models`：Provider 描述、默认模型、运营配置的模型列表、环境变量布尔状态、保存、切换、真实连接测试和模式 Banner。密钥不从浏览器输入、不返回原文。
- 全局 loading/error 边界继续使用；管理页面包含空状态、操作中状态、错误信息和 Sonner 成功反馈。

## 新增接口

| 接口 | 用途 |
| --- | --- |
| GET /api/planner | 返回保存配置和注册能力 |
| PUT /api/planner | 保存 Prompt、skillIds、toolIds、mandatoryCapabilities；须带 expectedVersion |
| POST /api/planner/preview | 输入 AgentRequest，生成计划并返回 valid、issues、reasoning、版本与耗时；不执行 Tool |
| GET /api/llm-config | 安全配置视图、当前生效模式、环境变量是否已配置、模型列表 |
| PUT /api/llm-config | 保存 Provider、model、temperature、enabled、timeoutMs、models；须带 expectedRevision |
| POST /api/llm-config/switch | 只切换 provider/model；须带 expectedRevision |
| POST /api/llm-config/test | 实际调用当前 Provider，可选传 provider；失败返回结构化 code/message/retryable/durationMs |

已有 Skill、版本、Tool 测试接口保持兼容。新配置仍通过统一 JSON 存储、文件锁和原子 rename 提交。冲突时返回 409，要求刷新。

Planner 的 skillIds/toolIds 为 null 表示跟随所有启用能力；空数组表示不允许任何对应能力。即使配置选择了某能力，执行时仍会检查注册中心当前启用状态。必需能力只会追加，不能借管理配置绕过价格或风险检查。演示 Provider 使用确定性规划，真实 Provider 会消费自定义 Prompt。

后台保存/切换后，llm-config.managed=true：默认 Provider 以持久化配置为准，避免 LLM_PROVIDER 环境变量覆盖页面切换。请求显式指定 Provider 仍优先；工作台默认选项为“跟随后台默认 Provider”。真实 Provider 的默认模型取后台保存值，业务 Skill 配置的独立模型继续优先。未通过后台保存的旧配置保留原环境变量优先行为。

模型列表是运营维护的目录，不是服务商授权模型发现接口。连接测试用于验证指定模型是否可调用。真实模式缺少密钥不会降级；fixture 测试明确表示未调用外部模型。密钥仍只读取服务端环境变量。

## 实际检查

| 命令 | 退出码 |
| --- | --- |
| pnpm add -D @playwright/test | 0 |
| pnpm validate（typecheck + lint） | 0 |
| pnpm build | 0 |
| pnpm test:admin --production | 0 |
| pnpm test:agent --production | 0 |
| pnpm test:smoke --production | 0 |
| pnpm test:admin-ui | 0 |

API 验收覆盖：Planner 持久化、限制 calculate_price 后预览非法且真实 Run 阻断、停用 risk-check 后不再被选择、mandatoryCapabilities 生效、配置修订冲突、真实 Tool 数据与错误记录、默认 Provider 切换影响后续 RunRecord、缺配置错误，以及敏感字段写入拒绝。

浏览器验收使用本机 Chrome 和隔离临时数据，覆盖 1280×720、1440×900、390×844，检查 `/skills`、Skill 编辑、`/tools`（展开测试）、`/planner`、`/models`。检查页面横向溢出、按钮文字截断及视口内可见按钮遮挡，并保存截图到 `artifacts/admin-ui/`。Skill 大表格在窄屏容器内横向滚动。

浏览器操作验证 Skill 编辑后刷新、版本 diff、Tool 实际执行、Planner 预览、Provider 切换后刷新，以及真实模式缺配置的结构化失败。浏览器无 pageerror。截图复核修复了 Skill 搜索图标与占位文字重叠。

密钥验证使用哨兵测试密钥：API、页面、客户端 JS、服务端日志均未出现该值。Provider SDK/HTTP 适配器使用本地模拟服务回归；没有使用外部付费密钥验证真实模型效果。

所有自动验收使用临时业务数据，结束后停止测试服务；不修改项目里的用户运行记录。
