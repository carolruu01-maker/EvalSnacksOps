# 运营闭环缺陷修复（2026-12-01）

## 修复

1. 失败 Run 转人工后，status 变为 HANDOFF，原规则仅按 ERROR/BLOCKED 状态筛选，导致失败样本从聚类中消失。现同时依据已结束 Run 的原 error 和风险 BLOCK 证据；正常转人工不会被标为 Bad Case。
2. 草案写入 applying 后进程中断，且 Skill 被其他操作修改时，重试返回冲突但草案永久停留 applying，重新生成也被拒绝。现保留 409 冲突与生产 Skill，解除草案应用锁定为 draft 并记录 recovery-conflict 审计；用户刷新后可重新生成并确认。

## 实际验证

修复前 `node scripts/verify-ops-recovery.mjs` 退出码 1，同时复现失败证据消失、草案卡在 applying。

修复后：

| 命令 | 退出码 |
| --- | --- |
| pnpm validate（typecheck + lint） | 0 |
| pnpm build | 0 |
| node scripts/verify-ops-recovery.mjs | 0 |
| pnpm test:ops --production | 0 |
| pnpm test:agent --production | 0 |

新增测试还验证：正常转人工不进入 Bad Case；中断冲突不改写生产 hash；可生成新草案；Skill 已提交但最终改进记录缺失时，同一草案重试不重复修改 Skill 或创建快照。

测试通过临时数据副本模拟中断状态，不修改用户生产数据。本次改动限于运营服务端逻辑，无页面结构变更。
