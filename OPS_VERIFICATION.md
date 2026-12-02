# SnackOps 运营中心验收（2026-12-01）

## 功能与数据链路

`/ops` 包含运行监控、评分与人工标注、改进建议与记录、版本与 A/B 四个可操作模块。Run 详情页可携带 runId 进入评分与标注。保留所有原页面、API 和数据。

- 监控读取真实 Run：总数、成功率、平均耗时、接管率、风险等级、失败步骤、最近运行及详情入口。比例与平均耗时以已结束运行计算；不是模拟数字。
- 1–5 分评分保存 runId、当时问题与回复、评分人、时间、备注和问题类型。1–2 分自动触发规则聚类。支持时间、评分、问题类型筛选。
- 标注保存 correctness/relevance/completeness/safety/tone/overall 六维分数、问答副本、原标注人及时间。状态支持 pending/accepted/rejected；审核使用 revision 防冲突，并单独记录审核人、时间与备注，不覆盖原标注人。
- 导出为 UTF-8 JSON，含格式版本、导出时间、数量和完整标注。已接受标注可加入评测集，必须由运营填写预期意图与关键词，不将坏回复自动作为标准答案；重复转入同一标注不会重复建用例。
- 确定性“规则聚类”收集失败 Run、低评分、低分标注，按问题类型和 Planner/Skill/Tool/Eval 方向形成建议，列出样本与证据。拒绝标注在下次同步后退出有效证据；原建议和处理历史保留。
- Prompt 草案采用规则生成，页面明确说明。生成只写入 improvements，不修改 Skill。草案包含基线 hash、原文、新文、diff；显式确认后通过现有 Skill 注册中心保存完整修改前快照再应用。
- 生成和应用串行化；重复确认同一草案幂等。生产 Skill 已变化时返回 409，不覆盖新内容。应用过程保存 applying 状态，遇到已提交 Skill、尚未完成改进记录的中断，可用同一草案重试核对快照后补记。
- 回滚恢复历史正文与运行参数，保留当前启用状态；回滚前保留新快照，版本号继续递增，不删除历史。
- Prompt A/B 是**人工离线对比**：冻结历史和当前 Prompt 两份正文，录入相同样本的实测回复、人工评分和评价人。不是自动 LLM 评测，也没有线上流量分配。旧的未绑定版本实验只读展示，不伪装已完成实验。

## 接口

| API | 方法 / 行为 |
| --- | --- |
| /api/ops | GET，按数据集合隔离读取错误 |
| /api/ratings | GET 筛选；POST 保存问答评分并同步规则建议 |
| /api/annotations | GET 筛选；POST 创建六维标注 |
| /api/annotations/[id] | GET；PATCH 状态审核，须 expectedRevision |
| /api/annotations/export | GET 下载 JSON，可附筛选参数 |
| /api/annotations/promote | POST 已接受标注进入 eval_cases |
| /api/improvements | GET；POST 重新聚类；PATCH 处理状态与备注 |
| /api/improvements/generate-prompt | POST，仅保存规则草案 |
| /api/improvements/apply-prompt | POST，improvementId/draftId/confirmed=true |
| /api/skills/rollback | POST，skillId/versionId/expectedHash/confirmed=true |
| /api/ab-tests | GET；POST 冻结两份版本；PATCH 保存人工对比 |

评分与标注查询参数：from、to（ISO 时间）、score（1–5）、problemType。页面日期按上海时区完整自然日筛选。旧评分/标注保留，不虚构原来未记录的维度和问答副本。

## 九项验收

| 验收项 | 实际结果 |
| --- | --- |
| 从 Run 创建低分评分 | 新建正常 Run，保存 1 分及问答快照 |
| 运营中心可见评分 | /api/ops 与浏览器均可读取 |
| 标注刷新仍存在 | API 读取一致，浏览器刷新后保留 |
| 导出可打开且字段正确 | 浏览器实际下载，JSON 解析并校验 runId/问答/六维分数/状态 |
| 低分进入改进建议 | 无需手动建建议，评分证据 ID 出现在规则聚类 |
| 草案不覆盖原 Skill | 生成前后 Skill hash 相同，diff 存在新增正文 |
| 应用前保存版本快照 | 确认应用后检查 before-edit 快照 hash 与原 Skill 一致 |
| 回滚恢复旧正文 | JSON 与 skills/*.md 均恢复旧正文，回滚前版本仍留存 |
| 请求失败不崩整页 | 损坏单个数据文件时其他集合可用；模拟 503 时导航和重试保留，恢复后可加载 |

额外测试覆盖审核冲突、拒绝未接受标注进入 Eval、重复加入 Eval 幂等、并发五次应用只提交一次、旧草案冲突、人工 A/B 保存与处理记录。

## 实际命令

| 命令 | 退出码 |
| --- | --- |
| pnpm validate（typecheck + lint） | 0 |
| pnpm build | 0 |
| pnpm test:ops --production | 0 |
| pnpm test:agent --production | 0 |
| pnpm test:smoke --production | 0 |
| pnpm test:ops-ui | 0 |

浏览器验收覆盖 1280×720、1440×900、390×844 下的四个运营模块，无页面横向溢出或按钮文字截断；截图位于 `artifacts/ops-ui/`。验收使用隔离临时业务数据和随机端口，结束停止服务，不改写用户现有 Run 或生产 Skill。

JSON 存储仍为单进程、按文件原子提交，不是跨文件数据库事务。反馈已保存但建议同步失败时，API 返回 warning，页面提示重试聚类；不会把已保存反馈谎报为丢失。运营人名称是本地手工登记，尚未接入账号认证。
