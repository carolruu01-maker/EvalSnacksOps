# SnackOps 最终工程与可用性验收

验收日期：2026-12-01。详细命令记录位于 `artifacts/final-core/results.json`，浏览器逐视口记录位于 `artifacts/final-ui/results.json`。以下覆盖本次收尾，前几轮功能实现保持不变。

## 本轮文件与新增内容

| 文件 | 变化 |
| --- | --- |
| `scripts/reset.ts` | 离线重置：预校验、路径检查、原子写入、结构化结果 |
| `scripts/runtime-lock.mjs` | 启动与重置共享排他锁、统一数据路径解析 |
| `scripts/serve.mjs` | 运行期间持锁，退出释放；仍支持默认 5000/DEPLOY_RUN_PORT |
| `scripts/reset-seed/*.json` | 13 份固定初始快照，恢复 19 Skills、19 初始版本、15 EvalCases 等 |
| `scripts/verify-reset.mjs` | 停服重置、幂等、基础数据保留、路径安全、无重置 API 验收 |
| `scripts/verify-final-core.mjs` | 可续跑核心套件、逐命令日志和退出码、构建期密钥哨兵扫描 |
| `scripts/verify-final-ui.mjs` | 三个视口完整浏览器路径，包含停服/重置/重启/刷新 |
| `scripts/test-server.mjs` | 测试服务器增加 stop/restart，用于真实离线重置验证 |
| `src/components/agent-workspace.tsx` | fixture 文案统一为“演示稳定模式” |
| `src/components/ops/center.tsx` | 运营中心增加“打开评测集与批次”入口 |
| `package.json`、`.gitignore`、`README.md` | 新脚本、运行锁忽略和操作说明 |

本轮未新增业务页面或 HTTP API，没有提供重置 HTTP 接口。基础业务 JSON 不改写。新增种子文件：skills、skill-versions、eval_cases、eval_batches、eval_jobs、annotations、improvements、ratings、ab-tests、planner-config、tools、tools-config、llm-config。

## 页面真实能力

| 页面 | 服务端真实功能 |
| --- | --- |
| `/` | Agent SSE 主链路、Planner、Skill/Tool、最终风控、评分及持久化 Trace |
| `/demo` | 简化聊天，复用同一主链路与上下文 |
| `/skills`、`/skills/[id]` | 查看/启停/编辑、修改前快照、版本正文与 diff |
| `/tools` | 启停、输入输出 Schema、真实数据工具测试及错误 |
| `/planner` | 配置与 Prompt 保存、启用能力范围、必需能力、真实计划预览及校验 |
| `/ops` | 运行监控、评分/标注/导出、评测集转入、规则改进草案、应用/回滚及人工 A/B |
| `/catalog`、`/data` | 业务数据摘要及 JSON 内容（服务端读取） |
| `/models` | 三种 Provider、模型/配置状态、连接测试、持久化切换，不展示密钥 |
| `/evals`、`/eval` | EvalCase CRUD、单条与多条 Agent 实跑、评分证据、批次创建和版本对比 |
| `/evals/batches/[id]` | 持久化批次报告、进度轮询、终态停轮询、实际回复和 Run 链接 |
| `/runs`、`/runs/[id]` | 运行历史与完整 Trace、风险、重试、人工接管和标注 |
| `/overview`、`/playground`、`/settings` | 运营摘要、兼容工作台入口及环境信息 |

## Provider 与安全

统一支持 `coze`（coze-coding-dev-sdk）、`openai-compatible`、`snacks-room-fixture`。fixture 是确定性演示生成器，仍经过真实 Planner/Skill/Tool/风控/评分，不冒充远程模型。真实 Provider 缺配置返回 PROVIDER_CONFIG_MISSING 等结构化错误，不降级成演示成功。

测试使用三个构建期密钥哨兵检查生产客户端静态资源；后台 API/页面/日志使用独立运行期哨兵检查。密钥只放服务端环境变量，配置页面仅返回 configured 布尔状态；禁止 NEXT_PUBLIC 前缀。真实外部模型的线上授权与服务可用性未验证，Provider 传输契约使用本地 mock 测试，缺配置与 fixture 使用真实应用路径测试。

## 启动

在项目目录运行：

```sh
pnpm install
pnpm dev
```

默认访问 `http://localhost:5000`。端口占用时：

```sh
DEPLOY_RUN_PORT=5001 pnpm dev
```

生产构建及启动：

```sh
pnpm build
pnpm start
```

Node 要求 >=22.12，项目记录 pnpm 11.25.0。本机验收使用 Node 26；没有验证每个支持的 Node 小版本。

## 切换 Provider

打开 `/models`，选择 Provider 和默认模型，点击“切换 Provider”，再点击“测试连接”。保存后 managed 配置优先于 LLM_PROVIDER 环境默认值。

- 演示：选择 snacks-room-fixture，无外部密钥。
- OpenAI 兼容：服务端 `.env.local` 设置 OPENAI_API_KEY、OPENAI_BASE_URL、LLM_MODEL；重启，再在页面切换并测试。
- Coze：服务端设置 COZE_API_TOKEN（或 COZE_CODING_API_KEY）、LLM_MODEL；如需自定义地址，设置 COZE_INTEGRATION_MODEL_BASE_URL。重启后切换并测试。

不要把真实密钥写入页面、源码或演示数据。重置会恢复已管理的 fixture 配置，但不会修改 `.env.local`。

## 重置

先停止所有使用该数据目录的服务，再执行：

```sh
pnpm snacks-room:reset
pnpm dev
```

重置恢复固定的 Skill、Skill 版本、EvalCase、Tool/Planner 配置和 fixture 模型配置；清空单条/批次评测历史、标注、改进、评分及 A/B 记录。保留商品、订单、用户、活动、优惠券、物流、政策、FAQ、转人工规则、工单和历史 Run，以免破坏业务数据或历史引用。

SNACKOPS_PROJECT_ROOT / SNACKOPS_DATA_DIR 使用与服务端相同的路径规则。启动命令和重置脚本共享数据目录的 `.snackops-runtime.lock`；服务运行时重置返回非零退出码并且不写入业务数据。SIGKILL 或断电可能遗留锁，需先检查锁里的 PID 确已退出，才可手动清理；不得在仍有服务运行时删除锁。直接运行 `next dev/start` 会绕过该脚本锁，必须改用 pnpm dev/start 或自行停服后再重置。

全部目标和种子先校验，再按文件写临时文件、fsync、原子 rename。拒绝 Skill 目录与目标文件符号链接、目录外路径。不是跨文件数据库事务：中断可能留下部分已重置文件，但不会产生半个 JSON；停服后重新运行可恢复一致初始状态。

## 验证记录与失败披露

- 首次 `pnpm test:reset` 退出 1；补充错误输出后再次退出 1，定位为 tsx/CommonJS 下 import.meta.resolve 不可用。改为按 codeRoot 解析依赖后通过。
- 首次 `pnpm test:final-core` 在 `pnpm test:store` 退出 1：沙箱内 Turbopack 无法启动 macOS FSEvent stream。已通过授权在沙箱外从失败项续跑，之前的 typecheck/lint/build/单测结果不被改写。
- Store 测试中的 500、Provider 测试中的 422、reset 运行中拒绝和符号链接拒绝，均为断言预期的负例；与测试命令本身失败区分。

最终执行结果和浏览器实际结果见随后的验收记录；不把未执行的远程模型调用算作成功。

## 边界与未接通能力

- 没有登录鉴权/RBAC，不能直接作为开放互联网生产后台。
- JSON 存储和批次执行面向单进程；没有分布式队列或跨实例锁。批次进程中断后标为 error，不自动恢复远程模型调用。
- LLM-as-a-Judge 未接通，明确使用规则评测并保留 REVIEW；规则安全审核不是完整语义证明。
- Coze/OpenAI 的真实线上请求未使用用户密钥验收；只验证传输契约、结构化失败和模式选择。
- A/B 为人工离线评估，改进聚类为规则聚类；不会伪装成线上随机实验或 LLM 分析。
- 主动取消批次的接口尚未提供；cancelled 状态可识别并停止轮询。
- 批次哈希依赖部署保留源码；不是防止磁盘管理员篡改的数字签名。

## 最终实际验收结果

| 命令或检查 | 最终退出码 |
| --- | --- |
| `pnpm install` | 0 |
| `pnpm typecheck` | 0 |
| `pnpm lint` | 0 |
| `pnpm test:eval-unit` | 0 |
| `pnpm test:eval-batch-unit` | 0 |
| `pnpm build` | 0 |
| `pnpm test:store` | 0 |
| `pnpm test:agent --production` | 0 |
| `pnpm test:smoke --production` | 0 |
| `pnpm test:admin --production` | 0 |
| `node scripts/verify-model-recovery.mjs` | 0 |
| `pnpm test:ops --production` | 0 |
| `node scripts/verify-ops-recovery.mjs` | 0 |
| `pnpm test:eval` | 0 |
| `pnpm test:eval-batch` | 0 |
| `pnpm test:reset` | 0 |
| `scan production client assets for 3 build-time secret canaries` | 0 |
| `pnpm test:final-core --resume` | 0 |
| `pnpm test:final-ui` | 0 |
| `pnpm validate`（最终补检） | 0 |

浏览器在三个视口均实际完成同一条完整路径，结果如下；reset 是真实 CLI 调用，使用隔离的数据副本，未清空工作目录数据。

| 视口 | Agent / Demo / Trace | Skill / Tool / Planner | 3 条单例与两批对比 | 重置两次与刷新 |
| --- | --- | --- | --- | --- |
| 1280×720 | PASS | PASS | PASS | PASS（退出码 [0, 0]） |
| 1440×900 | PASS | PASS | PASS | PASS（退出码 [0, 0]） |
| 390×844 | PASS | PASS | PASS | PASS（退出码 [0, 0]） |

页面未捕获 JavaScript 异常，关键页面无横向溢出。移动端对比截图：`artifacts/final-ui/390-comparison.png`。浏览器测试期间实际执行了 6 次成功 reset；另有重置专项测试验证运行中拒绝、符号链接拒绝和幂等性。

本段要求的工程收尾与验证已完成；上述线上模型、鉴权、多实例和 Judge 等边界保持明确，未声称已接通。
