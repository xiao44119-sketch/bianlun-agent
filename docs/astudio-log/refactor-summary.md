# 万机 Agent 重构 — AStudio 会话记录

## 任务

按 `AGENT_REFACTOR_PLAN.md`（任务书）将原“9 次互不相关的单轮提问 + 假数据 + 假兜底”重构为真多智能体辩论：真数据指标、真流式、取消与断点续跑、风控护栏、复现实验、论文页数据来源标注。

## 执行方式

- 宿主：AStudio（Acode 内核）。
- 上下文：一次性读入全仓库源码（约 1.5k 行）+ 任务书，作为 `/init` 级上下文，用于跨模块重构。
- 阶段推进：严格按任务书 P0 → P1 → P2，每阶段结束先 `npm run build` 通过再继续。

## 阶段记录

### 阶段 1：地基（流式 / 取消 / 错误分类）

- 重写 `src/lib/tokendance.ts`：新增 `chatStream`（SSE）、`signal`、`usage`、`TokenDanceError.kind`、`APP_PRICING` 单一开关、`isRechargeFailure`、连接状态。
- 新增 `src/lib/sse.ts`：SSE 增量解析器。

### 阶段 2：agent 内核

- 新增 `src/agent/`：`types / indicators / context / roles / pipeline / guardrails / runLog`。
- 重写 `useAgentRun`、`DebateBoard`，新增 `RatingCard`、`UsageBar`。
- 删除 `src/data/agents.ts`（角色逻辑迁入 `agent/`）。

### 阶段 3：UI 打磨

- 新增辩论气泡、评级刻度指针、流式光标（含 `prefers-reduced-motion` 关闭）。
- 走势图加 MA5/MA20 + 现价标记 + 中文 tooltip；市场热度按涨跌幅排序并支持点击切换。
- 首屏「一键演示」；`<title>` 随标的变化；「复制结论」；操作行窄屏两行。

### 阶段 4：数据资产

- 新增 `ReproExperiment`（5 次/轮 × N，二次确认，评级分布图，导出 JSON）。
- 论文页拆分「基于真实运行生成 / 随机伪严肃」，所有论文标注数据来源，删除编造实验数字。

### 阶段 5：收尾

- 删除死代码（`src/layout/*`、`ChartPanel.tsx`），移除 `@mantine/hooks`，保留并实际使用 `@mantine/notifications`。
- 懒加载拆包：`PaperLibrary`、ECharts（主包 < 500KB）。
- vitest 测试 18 项全过；更新 `.sites-check/contract.json` 成功路径；补 `README.md` 与 AStudio 证据。

## 模型说明

当前模型为 `deepseek-flash-latest`（并支持在钱包弹窗切换 `deepseek-v4.1-flash`、`deepseek-v4-flash-0731`、`qwen3.8-flash`），未使用 Spark-X2.6 等未选用模型。

---

## V2.0 演进校准（辩论 Agent · BIANLUN IC）

在完成上述 V1（万机 Agent）地基重构后，项目进一步演进并定名为 **辩论 Agent · BIANLUN IC**：
- 主战场收敛为 **5 步异构投委会**（多头进攻手 & 空头拆台手并行 → 核心分歧质询 → 首席风控官一票否决 → 主席终审 JSON）+ 6 道硬代码风控护栏 + T+5/T+20 历史情景统计；
- 新增首屏 **一句话自由提问（FREE ASK）** 与空仓调研 / 持仓诊断自动切换，覆盖全球指数、美股龙头、A/港股、黄金及高波动加密特征快照；
- 升级为 **官方双模 TokenPay**（TokenDance 托管 SDK + 独立 S256 PKCE OAuth 内存托管 + `X-App-URL` 归因 + 余额查询/兑换码核销 + 三分支恢复与断点续跑 + 深度思考模型空流兜底）；
- 移除早期「虚构伪严肃论文」与「SOP/路演一页纸」模板文案，精简为顶部「专题与压测」（宏观专题辩论 + 多轮一致性压测），并完成 32 项自动化单测与全端视觉验收。
