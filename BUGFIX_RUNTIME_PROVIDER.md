# 运行锁与 Provider 配置修复（2026-12-01）

## 已复现的问题

- 运行锁释放仅按路径删除：重复调用旧 release，或锁文件被替换后旧持有者退出，会删除后来持有者的锁。修复前两个单元测试都因新锁消失而失败，命令退出 1。
- 仅含空格的模型、密钥或地址被 Provider 当成已配置，但模型页面按 trim 显示未配置。修复前 OpenAI 兼容测试返回 PROVIDER_REQUEST_FAILED 而非 PROVIDER_CONFIG_MISSING，接口测试命令退出 1。

## 修复

运行锁增加每次获取的 UUID、文件身份核验和幂等释放，旧持有者不删除新锁。获取锁写入失败时关闭文件并清理本次创建的锁。强制终止遗留锁仍需确认进程退出后人工处理，不自动解锁仍运行的服务。

Provider 统一规范化环境配置与模型名称。空白 OpenAI/Coze 密钥、URL、模型视为缺配置，Coze 主密钥为空白时可以使用备用密钥。缺配置直接返回中文结构化错误，fixture 不受影响；调用过程中使用已校验的配置值，不重复读取未规范化的环境变量。

增加 `test:runtime-lock`、`test:provider-empty` 并加入核心套件。核心套件续跑按“命令相同且已成功”的连续前缀定位，防止套件新增测试后按旧索引跳过新测试。

## 实际验证

以下修复后命令退出码均为 0：

- `pnpm test:runtime-lock`（2 项）
- `pnpm validate`（typecheck + lint）
- `pnpm build`
- `pnpm test:provider-empty`（两个真实 Provider 空白配置错误 + fixture 成功）
- `pnpm test:reset`（运行中拒绝、幂等、基础数据保留、路径保护、重启）
- `pnpm test:agent --production`（fixture + Provider mock transport）
- `pnpm test:admin --production`（持久化、错误和密钥泄漏检查）

本轮没有修改页面布局，没有重新执行浏览器验收。没有使用用户密钥调用真实远程模型，也没有重置实际工作目录的数据。
