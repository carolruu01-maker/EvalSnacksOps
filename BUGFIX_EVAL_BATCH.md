# 批次对比与重复运行修复（2026-12-01）

## 修复

1. 不可比较的批次仍显示“已修复”或“新增失败”。原实现只设置 comparable=false，逐用例标签仍按 PASS/FAIL 变化给出质量结论。现在 API 和页面统一显示“观察差异（不可直接比较）”，保留原状态，不给修复结论。
2. 仅凭 status=done 就允许对比，未核对结果是否覆盖全部用例。现在核对结果集合、重复 ID 和结果中的用例快照，缺失或不一致一律不可直接比较。计数仍从逐条结果重算。
3. 页面成功创建后始终缓存同一个 requestId，导致相同参数再次运行拿到旧批次。现在只有失败/响应不确定的重试保留幂等键；成功确认并刷新后清除键，下次操作生成独立批次。提交过程仍用 ref 和按钮禁用阻止并发点击，API 幂等行为保留。

## 验证

修复前运行 `pnpm exec tsx --test scripts/eval-batch.test.ts`，退出 1，两项测试均准确复现对比缺陷。

修复后实际执行，退出码均为 0：

- `pnpm test:eval-batch-unit`：2 项对比边界测试。
- `pnpm validate`：typecheck 与 lint。
- `pnpm build`：生产构建。
- `pnpm test:eval-batch`：指定用例、幂等请求、新 Run、版本对比、ERROR 继续、中断与持久化回归。
- `pnpm test:eval-unit`：14 项评分器测试。
- `pnpm test:eval-batch-ui`：同参数再次运行生成新批次，浏览器交互回归。
- `pnpm test:eval`：单条 Eval、CRUD、SSE 与持久化回归。

浏览器测试补充了“不改任何参数，成功后再次提交必须得到不同 batchId”的断言，并保留终态停止轮询、刷新持久化、三个视口和错误重试检查。测试使用隔离数据，不修改真实业务数据。
