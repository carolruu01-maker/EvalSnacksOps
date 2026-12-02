# 批量评测与版本对比（2026-12-01）

## 使用

在 `/evals` 的“批量评测与版本对比”创建批次。可以选择指定用例，或使用全部 enabled 用例。已有批次时，重新进入页面默认选最近批次为回归基线，复用它的 caseIds；也可手动选择其他基线或新的用例集。修改标签和说明后创建下一次回归。

报告路径 `/evals/batches/[id]` 每秒轮询；done/error/cancelled 后停止，读取失败或 15 秒请求超时显示错误与重试，不无限 loading。每条记录显示真实回复、状态、关键词、价格/风险证据、实际能力执行路径、耗时和完整 Run Trace 链接。所有页面标识“规则评测，Judge 未启用”。

## API

- `POST /api/eval/batch/run`：返回 202 `{ batchId }`。
- `GET /api/eval/batch/[id]`：返回 `{ batch }`；缺失返回结构化 404/BATCH_NOT_FOUND。
- `GET /api/eval/batch`：历史列表。
- `GET /api/eval/batch/compare?before=ID&after=ID`：条件核验、指标与逐用例变化。

创建请求例：

```json
{
  "name": "客服回归",
  "versionLabel": "baseline-v1",
  "changeNote": "首次基线",
  "caseIds": ["case-001", "case-002", "case-003"],
  "provider": "snacks-room-fixture",
  "requestId": "f5b9191e-2fc8-430a-bc75-42422cd1225a"
}
```

示例 ID 需替换为实际 caseId。`caseIds` 省略时运行全部启用用例；若指定 baselineId 且未传 caseIds，则复用基线集合。空数组、重复 ID、无效或停用 ID 返回 400，无效项在 invalidIds 中列出。requestId 可省略由服务器生成；页面始终携带 UUID，相同请求重试不会重复创建。同一 requestId 对应不同内容返回 409。

## 持久化与执行

新任务存于 `data/eval_jobs.json`，原单条/旧批次数据保留。任务保存用例完整快照和哈希、Skill 版本/哈希、评分器源码哈希、Provider/模型、每个 Skill 的模型/温度/Token 参数、条件哈希、开始/结束时间、进度和逐条结果。结果也保存实际执行的 Skill/Tool 版本和能力路径。

创建后通过 Next `after` 调用后台执行器。每条重新调用同一个 `executeRun`，再用同一个 `scoreEvalCase` 评分；不读取旧回复生成新结果。每条结果逐次原子写入；单条 ERROR 后继续，整批环境不可用或配置/数据改变才结束为 error。工作进程重启后，未完成批次在读取时转为 error，并明确标记未执行项。

`plannedTotal = caseIds.length` 是计划用例数；`total` 是已有结果数，始终由 caseResults 重算，满足 `total = passed + failed + review + errors`。运行中以 currentIndex/plannedTotal 展示进度；正常结束时 total 等于所选用例数。整批中断时，未执行项记录 ERROR 及中断原因（runId=null），不会伪造 Agent 回复。ERROR 和 REVIEW 不进入质量通过率分母。

直接修改旧批次 passed 字段不会影响统计：读取时从 caseResults 重算，新批次重新执行生成独立 runId。此保护不是防止有磁盘写权限者篡改全部证据的签名机制。

## 对比规则

核验 caseIds、完整用例快照/哈希、评分器、Provider、模型、参数、Planner/Tool 配置、业务数据和执行实现哈希。任何不一致显示“不可直接比较”，只展示观察差异，不给版本变好的结论。

Skill Prompt/版本允许作为实验变量；启用状态、依赖、模型和采样参数仍必须一致。显示 FAIL→PASS“已修复”、非 FAIL→FAIL“新增失败”，以及状态相同但回复变化。ERROR→PASS 单列状态变化，不冒充产品质量修复。显示四类数量、仅 PASS/FAIL 的通过率和平均耗时变化。

## 验收与边界

接口测试用隔离数据和本地模型 transport mock：实际执行完整 Planner/Skill/Tool/风控/评分链，通过编辑 Skill Prompt 让模型产生不同回复，同时验证修复、回归和回复变化；不篡改批次结果。fixture 测试同样重新执行完整链路。

- 3 个指定 caseId，done 后 total=3，结果 ID 精确匹配。
- baseline-v1 / risk-fix-v2 同 caseIds、同用例/评分器哈希，各自不同 runId。
- 对比同时出现“已修复”“新增失败”“状态不变但回复改变”。
- 全部用例 ERROR 时批次仍 done，failed=0；中断进程则 error。
- 修改旧 passed=999 后读回真实数量，新批次独立执行。
- 页面刷新后报告保留，终态停止轮询，失败可重试，三个视口无横向溢出。

实际测试命令及退出码见下表（最终执行后记录）：

| 命令 | 退出码 |
| --- | --- |
| `pnpm validate`（typecheck + lint） | 0 |
| `pnpm build` | 0 |
| `pnpm test:eval-batch` | 0 |
| `pnpm test:eval-batch-ui` | 0 |
| `pnpm test:eval-unit`（14 项） | 0 |
| `pnpm test:eval` | 0 |
| `pnpm test:smoke --production` | 0 |

证据：`artifacts/eval-batch-acceptance.json`；截图：`artifacts/eval-batch-ui/`。测试副本结束后清理，不往真实业务数据灌入测试批次。

本实现适合当前单进程 Node 部署；不是跨实例队列。Next after 受托管平台执行时限限制；进程中断会标记失败，需新建回归，不自动重跑可能已调用的模型。部署需保留源码以计算实现与评分器哈希。cancelled 状态可识别并停止轮询，本段未提供用户主动取消接口。
