# Agent 主链路与接口

## Provider 配置

`data/llm-config.json` 显式默认 `snacks-room-fixture`。未通过管理后台保存时，环境变量 `LLM_PROVIDER` 可覆盖默认值。通过 `/models` 保存或切换后，持久化配置 `managed=true`，后台默认 Provider 与模型优先于环境默认；页面仍可为本次运行明确指定 Provider。详见 [管理后台说明](./ADMIN_VERIFICATION.md)。真实模式未配置、请求失败、超时均返回结构化中文错误，不会自动改用 fixture。

```sh
# 明确启用演示
LLM_PROVIDER=snacks-room-fixture pnpm dev

# OpenAI 兼容服务，在 .env.local 填写
LLM_PROVIDER=openai-compatible
OPENAI_API_KEY=你的密钥
OPENAI_BASE_URL=https://你的服务/v1
LLM_MODEL=你的模型

# Coze SDK，在 .env.local 填写
LLM_PROVIDER=coze
COZE_API_TOKEN=你的密钥
LLM_MODEL=你的模型
# 可选 COZE_INTEGRATION_MODEL_BASE_URL
```

密钥不写进 data 或 Trace。`coze-coding-dev-sdk@0.7.32` 使用 `Config` 和 `LLMClient.invoke`。该版本 LLMConfig 不暴露 maxTokens 参数：Coze 的生成长度由模型/服务端控制，不能保证 Skill 配置的 token 上限；OpenAI 兼容服务通过 max_tokens 传递该值。两者都有应用层超时，Coze 也设置 SDK timeout；SDK 没有公开 AbortSignal 参数，因此应用超时后不再使用迟到结果，但不能保证远端立刻停止计费。

Skill 模型字段填 `local-rules`（兼容旧数据）或 `inherit` 时继承 Provider 模型，其余值作为该 Skill 的模型覆盖。真实 Provider 使用注册的 system prompt、temperature 和模型参数。fixture 输出是可重复演示，不衡量真实模型效果。

## 执行次序

1. 持久化 RUNNING 记录并校验 Provider 配置。
2. 从当前启用的注册能力生成结构化 Plan。系统独立识别必需业务能力，模型不能删掉这些约束。
3. 独立 Validator 校验存在性、启用状态、工具所属 Skill、必需能力、步骤覆盖及顺序。最终必须依次执行 response-generator 和 risk-check。错误保存到 validationErrors，页面以文字和红色显示。
4. 顺序执行 Plan。工具输入可引用先前输出，例如 `{"$ref":"products.output.products.0.id"}`；不存在的引用、越权引用、工具错误、停用或运行中修改的 Skill 会停止正常执行。
5. 生成候选回复后调用注册的 risk-check Skill，并追加确定性证据检查。只有两者都 ALLOW 才发送候选回复。安全反诈提醒正常允许；危险指令或错误价格会阻断。未审核完毕的回复不会作为最终业务回复发送。
6. 根据真实执行证据计算评分、生成报告、保存完整 RunRecord，再发送 done。评分不由 fixture 写死；Eval 同样调用完整执行链路后再检查意图和预期关键词。

Trace 包含 stepId、type、input、output、durationMs、status、error 和 startedAt。运行保存 provider、model、Skill 版本与 hash、Tool 配置/契约指纹。旧记录兼容读取并标识未经过新风险审核，不伪装成新链路成功。

独立风险规则是有限的规则补充，不是对任意自然语言的完备安全证明。真实模型的风控能力仍需独立评测；生产上线还需鉴权、权限隔离、数据脱敏和多进程存储。

## API

### POST /api/agent/run

```json
{
  "userInput": "3袋每日混合坚果多少钱？",
  "provider": "snacks-room-fixture",
  "source": "api",
  "conversationHistory": [],
  "mandatoryCapabilities": []
}
```

可选 conversationId。source 支持 workspace、demo、api、eval、retry。Provider 省略时取环境/文件配置。

响应为 SSE，事件依次包括 start、step、plan、reply、error、done。step 包含 RUNNING 和最终状态；执行错误保存在 RunRecord 中，SSE HTTP 状态仍为 200，应检查 error/done 的 status。请求结构错误在建立流之前返回 HTTP 400。持久化失败的 done 包含 persisted=false，不声称已经保存。断开查看连接不会丢弃服务端正在执行的审计记录。

- `GET /api/runs?page=1&limit=20`：返回 `{items,total,page,limit}`，limit 最大 100。
- `GET /api/runs/[id]`：完整 RunRecord。
- `POST /api/run/retry`：`{"runId":"..."}`，创建一个新运行，保留 retryOf 与会话。
- `POST /api/runs/[id]/handoff`：`{}`，标记 HANDOFF 并幂等创建工单；原 error 和审计证据保留。
- `POST /api/runs/[id]/annotate`：`{"label":"需要改进","note":"具体说明"}`。
- `POST /api/explain`：`{"runId":"..."}`，依据持久化证据解释计划、风险和失败步骤，不生成猜测性理由。
- 旧 `POST /api/runs` 接受 `{"input":"..."}`，委托同一链路并返回完整记录。执行失败仍返回已创建的记录（201），以 record.status 判断结果。

## 验收

`pnpm test:agent` 在临时数据副本上执行需求中的推荐、价格、订单物流、反诈、禁用 Skill、工具故障、刷新持久化，另覆盖 SSE、分页、重试、接管、标注与 Eval。

真实 Provider 适配器使用本地模拟 HTTP 服务验证传输契约，包含通过 Coze SDK 的实际调用、JSON 无效、价格工具遗漏、风险模型错误放行时的规则阻断、Skill 超时和缺配置。模拟服务不会发起付费模型调用，不代表已验证真实模型效果。

执行证据：`artifacts/agent-acceptance-runs.json`；服务日志位于 `artifacts/*-server.log`。测试不覆盖项目演示数据。
