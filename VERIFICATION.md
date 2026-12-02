# Bug 修复与验收记录

验证日期：2026-11-30（Asia/Shanghai）。

## 修复

1. 折扣金额浮点误差：测试复现 45 分商品九折时折扣被算成 4 分。改用十进制精确分数和 BigInt 计算折扣，半分向上舍入为 5 分。
2. React Server Components 序列化：运行页面发现 Zod 生成的 Schema 含非 JSON 成员，触发客户端 props 警告。现在发送前转换成纯 JSON，回归测试检查服务端日志中无此警告。
3. Skill 工具依赖绕过：移除 requiredTools 后，本地适配器仍可能执行硬编码工具。统一调用入口现在拒绝未声明工具，返回 409 / TOOL_NOT_DECLARED。
4. 编辑器保存基线：保存后立即更新本地基线，避免路由刷新尚未结束时仍误判为未保存。
5. 修复 package.json 测试命令缺少实现，补齐可独立执行的业务和存储验收；测试自动清理临时 API，并恢复 Next.js 生成的配置变动。

## 最终命令结果

| 命令 | 退出码 / 结果 |
| --- | --- |
| pnpm typecheck | 0 |
| pnpm validate（包含 typecheck + lint） | 0 |
| pnpm build | 0 |
| pnpm test:smoke | 0 |
| pnpm test:store | 0 |
| pnpm test:smoke --production | 0 |
| pnpm start | 1，系统已有进程占用 5000（EADDRINUSE） |
| DEPLOY_RUN_PORT=5001 pnpm start | 成功进入 Ready |
| curl 首页与 /api/health | 0；首页 HTTP 200；健康检查 ok、23 个集合 |

验收后已关闭本次启动的服务。未停止占用 5000 的其他进程。

## 覆盖范围

- 9 个页面的 HTTP 响应、健康检查、启用 Skill/Tool API。
- Skill 停用后不出现在启用列表且 Planner 拒绝执行；Tool 停用后无法测试和执行。
- Skill 编辑后 JSON、正文文件一致；保存版本后再次读取仍存在；修改前快照与 diff 内容正确。
- 并发相同 hash 的编辑只有一个成功；旧 hash 返回 409。
- 客户端 ../../ 路径字段被拒绝；符号链接写入被拒绝，链接目标不变。
- 11 个 Tool 的示例输入；商品结果与真实数据文件一致。
- 库存聚合、负数量、未知字段、过期券、新客资格、优惠互斥、折扣半分舍入。
- 运行轨迹、8 次并发接管只创建一个工单、全部内置 Eval 用例通过。
- 存储临时 API：64 个并发更新无丢失；120 次读取始终是完整 JSON；rename 故障、非法数据和 updater 异常均保留原字节；失败后锁释放；不同文件不被同一全局锁阻塞；无临时文件遗留。

测试使用临时数据副本，不修改项目演示数据。未进行浏览器视觉或交互自动化验收。本地规则模式与单进程 JSON 存储的边界见 README。
