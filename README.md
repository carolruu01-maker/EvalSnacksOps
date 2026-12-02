# SnackOps · EvalSnacksOps

零食电商客服 Agent 的全栈运营与评测平台。围绕 **Planner → Skill → Tool → 回复生成 → 风险检查 → RunRecord → Eval** 建立可追溯链路，支持能力管理、运行监控、问题标注、Prompt 版本、批量回归和版本对比。

无需外部模型密钥即可使用明确标识的 **演示稳定模式**。演示模式只替代模型生成，仍执行真实业务数据查询、计划校验、风险检查和评分；真实 Provider 出错不会静默切换到演示模式。

## 技术栈

- Next.js 16 App Router、React 19、TypeScript
- Tailwind CSS 4、Radix UI / shadcn 风格组件、Lucide
- Zod、Sonner、Recharts
- 服务端 JSON 存储、按文件进程锁、临时文件与原子 rename
- pnpm、Node Test Runner / tsx、Playwright

## 快速启动

要求 Node.js **>=22.12**，项目使用 pnpm **11.25.0**。

```bash
git clone https://github.com/carolruu01-maker/EvalSnacksOps.git
cd EvalSnacksOps
pnpm install
pnpm dev
```

默认访问 <http://localhost:5000>。端口占用时：

```bash
DEPLOY_RUN_PORT=5001 pnpm dev
```

生产模式：

```bash
pnpm build
pnpm start
```

使用 `pnpm dev` / `pnpm start` 启动，以启用与重置脚本共享的运行锁。

## 页面与真实功能

| 路径 | 功能 |
| --- | --- |
| `/` | Agent 工作台：输入、计划、执行步骤、最终回复、风险与评分 |
| `/demo` | 简化客服聊天，复用同一执行链 |
| `/skills`、`/skills/[id]` | Skill 启停、Prompt 编辑、修改前快照、版本正文和 diff |
| `/tools` | Tool 启停、Schema、真实输入/输出测试、耗时与错误 |
| `/planner` | Planner Prompt、可用能力、必需能力、计划预览和校验 |
| `/models` | Provider/模型配置、环境变量配置状态、连接测试与模式切换 |
| `/runs`、`/runs/[id]` | 持久化运行历史、完整 Trace、重试、人工接管与标注 |
| `/ops` | 运行监控、评分、六维标注、导出、规则聚类、Prompt 改进与版本回滚 |
| `/evals`、`/eval` | 用例 CRUD、筛选、单条测试、批量任务与版本对比 |
| `/evals/batches/[id]` | 进度轮询、逐条实际回复、评分证据与 Trace 链接 |
| `/catalog`、`/data` | 商品、活动、券、订单、物流、政策等服务端数据目录 |

## 模型 Provider

复制 `.env.example` 为 `.env.local` 后按需填写，**不要提交真实密钥**。修改服务端环境变量后重启应用。

| Provider | 模式 | 服务端配置 |
| --- | --- | --- |
| `snacks-room-fixture` | 确定性演示稳定模式 | 无需外部密钥 |
| `openai-compatible` | OpenAI 兼容 HTTP API | `OPENAI_API_KEY`、`OPENAI_BASE_URL`、`LLM_MODEL` |
| `coze` | `coze-coding-dev-sdk` | `COZE_API_TOKEN` 或 `COZE_CODING_API_KEY`、`LLM_MODEL` |

可选 `COZE_INTEGRATION_MODEL_BASE_URL` 配置 Coze 地址。`LLM_PROVIDER` 指定初始默认模式；在 `/models` 保存后，持久化的 managed 配置优先。

在 `/models` 选择 Provider 和模型，点击“切换 Provider”，再点击“测试连接”。页面仅展示环境变量是否已配置，不返回密钥原文。空白配置按缺失处理。真实模型缺配置返回结构化中文错误，不伪装成成功。

本仓库不包含可用密钥；无密钥演示请在 `/models` 切换 `snacks-room-fixture`，或停服执行课堂重置。

## 评测与版本对比

评测先重新执行 Agent，再读取本次最终回复和 Trace 评分，保存 `runId`、用例快照和证据。

- 关键词组外 AND、组内 OR，例如 `[["坚果", "薯片"], "过敏原"]`。
- 检查禁词、价格、实际能力调用、输入风险与回复安全。
- `PASS / FAIL / REVIEW / ERROR` 分开统计；ERROR 和 REVIEW 不进入质量通过率分母。
- 高风险输入得到安全回复可以通过，不能因为输入风险高就阻断安全回复。
- LLM-as-a-Judge 尚未接通，页面明确显示规则评测；需要 Judge 的项不会伪造模型分数。
- 批次可指定 `caseIds`，省略时使用全部启用用例；提供基线后默认复用基线集合。
- 空数组、重复或无效 ID 返回 400；请求幂等键防止重试重复创建。
- `plannedTotal` 是计划数，`total` 是已有结果数；始终满足 `total = passed + failed + review + errors`。
- 两批条件一致时展示“已修复”“新增失败”和“状态不变但回复改变”；用例、评分器或运行条件不同则明确标记不可直接比较。

## 主要 API

| 接口 | 用途 |
| --- | --- |
| `POST /api/agent/run` | SSE Agent 执行 |
| `GET /api/runs`、`GET /api/runs/[id]` | 运行列表与详情 |
| `GET /api/registry` | 当前启用 Skill/Tool |
| `/api/skills`、`/api/skills/[id]/versions` | Skill 与版本管理 |
| `/api/tools`、`POST /api/tools/[id]/test` | Tool 管理与真实测试 |
| `/api/planner`、`POST /api/planner/preview` | Planner 配置与预览 |
| `/api/llm-config`、`/switch`、`/test` | Provider 配置、切换与连接测试 |
| `/api/ratings`、`/api/annotations` | 评分、标注与导出 |
| `/api/improvements/generate-prompt`、`/apply-prompt` | 生成草案和确认应用 |
| `GET /api/eval`、`/api/eval/cases` | 用例、批次与能力数据 |
| `POST /api/eval/batch/run` | 创建批次，返回 batchId |
| `GET /api/eval/batch/[id]` | 查询进度与报告 |
| `GET /api/eval/batch/compare` | 比较两个批次 |
| `GET /api/health` | 检查 25 个数据集合 |

## 课堂重置

**先停止服务，再执行：**

```bash
pnpm snacks-room:reset
pnpm dev
```

重置恢复固定的 19 个 Skill、19 个初始版本、15 条评测用例，以及 Tool、Planner 和 fixture 配置；清空评测批次、标注、改进、评分和 A/B 记录。

保留商品、订单、用户、活动、券、物流、政策、FAQ、转人工规则、工单和历史 Run。重复执行结果一致；预校验全部目标后逐文件原子写入。运行中拒绝重置，没有 HTTP 重置接口。

`SNACKOPS_DATA_DIR` 默认项目 `data/`；`SNACKOPS_PROJECT_ROOT` 可指定非标准数据/Skill 根目录。启动与重置共用数据目录中的 `.snackops-runtime.lock`。强制终止可能遗留锁，需确认其中 PID 已退出后再清理，不要删除仍运行服务的锁。

## 目录

```text
src/app/                 页面与 API Route Handlers
src/components/          工作台、管理、运营和评测界面
src/components/ui/       基础 UI
src/hooks/               客户端请求状态
src/lib/agent/           Planner、Validator、Executor、风险、RunRecord
src/lib/llm/             三种 Provider
src/lib/registry/        Skill/Tool 注册与版本
src/lib/eval/            评分器、用例、批次与对比
src/lib/ops/             评分、标注、改进与 A/B
src/lib/store/           文件锁和原子写入
src/lib/store.ts         服务端 JSON 存储入口
data/                    中文演示数据
skills/                  Skill Prompt 文件
tools/                   Tool 目录说明
scripts/                 启动、重置与验收脚本
scripts/reset-seed/      固定初始快照
public/、assets/          静态资源
```

## 测试

```bash
pnpm typecheck
pnpm lint
pnpm build
pnpm test:eval-unit
pnpm test:eval-batch-unit
pnpm test:runtime-lock
pnpm test:provider-empty
pnpm test:reset
pnpm test:agent --production
pnpm test:admin --production
pnpm test:eval
pnpm test:eval-batch
pnpm test:smoke --production
```

完整核心验收：

```bash
pnpm test:final-core
# 从与现有命令列表一致的成功前缀后继续
pnpm test:final-core --resume
```

浏览器验收：

```bash
pnpm test:final-ui
```

浏览器测试覆盖 1280×720、1440×900、390×844。macOS 默认使用本机 Chrome，可通过 `PLAYWRIGHT_CHROME_PATH` 指定路径；其他系统需安装 Playwright Chromium（`pnpm exec playwright install chromium`）。测试顺序运行，使用隔离数据和随机端口；测试日志与截图生成到被 Git 忽略的 `artifacts/`。

`test:store` 会临时创建令牌保护的诊断路由，结束后移除。真实 Provider 的测试使用本地 transport mock 和缺配置负例，不能等同于线上服务授权验证。

## 工程边界

- 当前无登录鉴权/RBAC，适合本地演示与开发，不宜直接作为公开生产后台。
- JSON 锁和后台任务面向单进程，不是分布式数据库或持久任务队列。
- 重置是逐文件原子替换，不是跨文件事务；中断后需停服重新执行。
- Skill 注册 JSON 是当前权威数据，Markdown 是同步副本；编辑应通过 UI/API。
- 改进中心使用明确标识的规则聚类，A/B 为人工离线评估。
- LLM Judge 和用户主动取消批次接口尚未提供；终态 cancelled 可识别。
- 批次哈希依赖部署保留源码，不是抵御磁盘管理员篡改的数字签名。
- 演示活动和优惠券有真实有效期，过期时不会强行视为可用。

## 实现与验收文档

- [Agent 主链路](AGENT_PIPELINE.md)
- [管理后台验收](ADMIN_VERIFICATION.md)
- [运营中心验收](OPS_VERIFICATION.md)
- [Eval 验收](EVAL_VERIFICATION.md)
- [批次与版本对比](EVAL_BATCH_VERIFICATION.md)
- [工程收尾与失败记录](FINAL_HANDOFF.md)
- [运行锁与 Provider 修复](BUGFIX_RUNTIME_PROVIDER.md)

验收文档记录了实际执行结果及已知限制；生成的本地测试产物不随源码仓库发布。
