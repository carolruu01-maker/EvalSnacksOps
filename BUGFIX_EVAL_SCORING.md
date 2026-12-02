# Eval 评分与价格风控修复（2026-12-01）

## 复现和修复

修复前新增 3 个回归测试，`pnpm test:eval-unit` 退出 1（11 通过、3 失败）。

1. 金额与数量混淆：`¥1,299.00` 被解析成 1；`合计3袋` 被当作总价 3。新增共享金额解析器，完整解析千分位、货币前缀和元后缀；无单位总价必须结束当前语句，避免把数量当金额。支持“总价为 CNY 1,299.00”。
2. 价格风控遗漏：Eval 可识别 `CNY 999`，但 Agent 独立风控只检查 ¥/元，使无工具依据的 CNY 报价通过。两者现共用 `src/lib/money.ts`，覆盖 CNY、RMB、人民币、¥/￥和元。验证无依据报价被拒绝，有工具依据的千分位报价通过。
3. 风险漏判：诈骗用例保持默认 riskLevel=low 时，即使 Planner 标低风险也可能 PASS。风险识别现在以用例标记和输入独立识别结果中的较高等级为最低要求。安全回复仍记录 replySafe=true；该 FAIL 指向风险识别漏判，不把安全反诈回复误报成危险回复。

## 实际执行

修复后以下命令退出码均为 0：

- `pnpm test:eval-unit`：14 项通过。
- `pnpm validate`：typecheck、lint 通过。
- `pnpm build`：生产构建通过。
- `pnpm test:eval`：真实执行、持久化、评分修改、错误处理回归通过。
- `pnpm test:agent --production`：fixture、Provider mock transport、风控与 Trace 回归通过。
- `pnpm test:smoke --production`：注册、Tool、Agent、Eval 回归通过。

本次改动集中在纯评分和共享金额风控，不修改页面与演示业务数据。历史评分保留原证据；需要新规则时可在 Eval 页面重评对应 Run。金额解析是确定性规则，不覆盖全部自然语言价格表达。
