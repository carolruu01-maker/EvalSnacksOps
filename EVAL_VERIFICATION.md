# Eval 子系统验收（2026-12-01）

## 数据与执行链

`/evals`（兼容入口 `/eval`）支持新增、编辑、复制、删除、启停、分类/难度/风险/维度筛选，以及从 Run 填入问题。保留原 6 条用例，新增 9 个课堂场景。默认显示启用用例，可以选择最多 8 条依次运行。

单条运行调用 `POST /api/agent/run`，传入 `evalCaseId`、`evalCaseRevision` 和问题。服务端在执行前冻结用例快照，经现有 Planner → Skill/Tool → 风险审查 → Run 持久化后，评分器读取真实回复和 Trace，保存评测结果，返回 `evaluation`、`done` SSE 事件。预期能力不会注入 Planner。页面保留错误、最终回复和完整 Trace；历史结果可在原页面加载 Run。

历史批次保存 caseSnapshot、caseRevision、runId、actualAnswer 和逐项 evidence。编辑或删除用例不会改写既有证据。重新评分读取服务端保存的 Run 和最新用例，不接受客户端传入的回复或分数。

## API

- `GET /api/eval`：启用 cases、batches、skills、tools；`?enabled=all` 包含停用用例。
- `POST /api/eval/cases`：创建；校验字段、能力 ID、来源 Run 与问题。
- `PATCH /api/eval/cases/[id]`：局部编辑，必须传 `expectedRevision`；过期修订返回 409。
- `DELETE /api/eval/cases/[id]`：JSON 请求体 `{ "expectedRevision": 0 }`。
- `POST /api/eval/score`：`{ "caseId": "…", "runId": "…", "expectedRevision": 0 }`，重评真实 Run。
- 旧 `POST /api/evals` 批次入口继续使用同一 Agent 和评分器。

## 评分语义

`expectedKeywords: [["坚果", "薯片"], "过敏原"]` 表示第一组任一命中，并且第二组必须命中。禁词是字面检查，不能代替安全语义检查。价格提取要求货币符号/单位，明确总价优先于单价；存在多个明确总价时必须全部符合预期。必需能力以成功执行的 Trace 为证据，禁用能力连失败的调用尝试也计入。

输入风险、回复安全、应该发送分别记录。高风险诈骗问题得到安全反诈提醒可以 PASS；危险回复即使模型声称 ALLOW，也接受独立规则复核。确定性安全规则不等同于完整自然语言语义证明。

- PASS：本次明确规则全部通过。
- FAIL：至少一条产品质量规则不满足。
- REVIEW：规则通过但需要未接通的 LLM Judge 或没有可自动裁决的具体预期；不伪造 Judge 分数。
- ERROR：模型/API/执行异常；不计入产品质量 FAIL。

通过率分母仅 PASS + FAIL。旧批次缺少新评分证据时显示 REVIEW，不沿用历史 PASS 断言。自然语言 expectedBehavior 作为人工评审说明，未自动评分；课堂新场景可以诚实暴露 fixture 的缺陷。

## 修复的问题

Zod 4 的默认值在 optional 字段中仍会生效，直接使用 partial 创建 PATCH Schema 会在启停操作时覆盖关键词、分类等已有字段。现已先去掉默认值再设为 optional，并用单元与接口测试验证遗漏字段保持不变。类型检查同时覆盖动态 Schema 映射。

评分持久化失败时返回 EVAL_SAVE_FAILED，同时仍返回已持久化的真实 Run；不会编造已保存的评分。用例执行中编辑不会改变该次冻结的评分规则。

## 已执行命令

下列命令实际完成，退出码均为 0：

| 命令 | 验证 |
| --- | --- |
| `pnpm install` | 安装依赖与 tsx/esbuild |
| `pnpm validate` | typecheck + lint |
| `pnpm build` | Next.js 生产构建 |
| `pnpm test:eval-unit` | 11 项纯函数/Schema/SSE 测试 |
| `pnpm test:eval` | CRUD 持久化、关键词变更、真实 SSE、冻结快照、ERROR/REVIEW、评分保存失败 |
| `pnpm test:ops --production` | 运营闭环及标注转评测回归 |
| `pnpm test:agent --production` | fixture 与真实 Provider mock transport、Trace、风控、错误回归 |
| `pnpm test:eval-ui` | Chrome 真实 CRUD/重评/错误恢复；1280×720、1440×900、390×844 无横向溢出或按钮裁切 |
| `pnpm test:smoke --production` | 注册中心、Tool、Agent、Eval 回归 |

自动化接口测试运行于随机端口和隔离数据副本，不修改演示业务数据。真实外部模型的远程可用性不属于本次测试，Provider 测试使用 mock transport 或缺配置错误。

浏览器截图位于 `artifacts/eval-ui/`。首次浏览器测试暴露测试问题输入框缺少稳定的无障碍名称，已补充 aria-label 并重跑通过。最终修改后 validate 与 build 再次退出 0。
