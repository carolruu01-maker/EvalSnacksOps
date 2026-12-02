# 管理后台缺陷修复（2026-12-01）

## 修复内容

1. **无效环境 Provider 阻断管理页恢复。** 原先 LLM_PROVIDER 拼错时，GET /api/llm-config 返回 422，模型页面进入错误边界。现在管理读取返回保存配置、active=null 和结构化 activeError，页面明确显示“配置错误”；用户可以选择有效 Provider 并持久化切换。连接测试仍报错，不会静默切换演示模式。
2. **Planner 校验未落实执行顺序和引用约束。** 原先需求提取排在工具之后仍显示预览合法；未来步骤引用也只能到执行阶段才失败。现在必须先且仅执行一次 need-extraction；引用只能指向先前步骤，拒绝保留路径、混合引用字段和无效引用结构。非法计划在执行任何工具之前阻断。
3. **保留步骤名会破坏输出字典。** 拒绝 __proto__、constructor、prototype 作为 stepId；Executor 使用无原型字典保存步骤结果，避免原型属性干扰。

## 复现与验证

修复前实际执行：

- `node scripts/verify-model-recovery.mjs`：退出码 1，复现管理读取返回 422，无法获取恢复配置。
- `pnpm test:agent --production`：退出码 1，复现 late-extraction 计划预览 valid=true。

修复后实际执行：

| 命令 | 退出码 |
| --- | --- |
| pnpm validate（含 typecheck、lint） | 0 |
| pnpm build | 0 |
| node scripts/verify-model-recovery.mjs | 0 |
| pnpm test:agent --production | 0 |
| pnpm test:admin --production | 0 |
| pnpm test:admin-ui | 0 |

新增回归覆盖无效环境配置的明确错误、管理页面恢复、切换后真实 Run 成功，以及需求提取顺序、未来步骤引用、保留步骤名在预览和 Executor 中同时阻断。原有正常价格上游引用继续通过。

浏览器回归覆盖三个视口和五个管理页面，包含 Skill 保存/刷新/diff、Tool 实测、Planner 预览、Provider 切换/刷新/错误展示。所有服务端数据修改均发生在隔离临时副本中。真实 Provider 适配器使用本地模拟服务，不表示已验证外部模型效果。
