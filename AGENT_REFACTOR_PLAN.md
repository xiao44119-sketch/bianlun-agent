# 万机 Agent 改造任务书（直接交给 AStudio 执行）

> 本文件就是任务书。整份喂给 AStudio 开跑即可，不需要再口头转述。每个阶段结束必须满足该阶段的完成条件，再进入下一阶段。

## 0. 执行须知与硬约束

- 项目是**纯前端 SPA**（React 19 + Mantine + ECharts + Vite），模型调用只能走 `window.tokendance.fetch`。**不要新增后端、不要换 UI 库、不要改 `public/tokendance-sdk.js`。**
- 按 P0 → P1 → P2 顺序执行；**每阶段结束先 `npm run build` 通过**，再汇报改动列表、构建结果和遗留问题。
- 遵守三条产品原则，贯穿所有改动：

  1. **真辩论**：后发言的角色必须读到前面角色的发言（依赖真实可见）。
  2. **不伪造**：任何非模型产出（兜底评级、演示行情、示意论文、模板兜底）都必须在 UI 上显式标注来源。
  3. **可恢复**：任何一步失败，只重试该步及其下游，不重跑已完成的步骤、不重复计费。

- 禁止事项：不写虚假的运行记录、不编造实验数字、不把本地兜底伪装成模型输出、不声称使用未选用的模型或未提供的能力。

## 1. 目标架构与模块契约

新增 `src/agent/` 层，把编排逻辑与 UI 解耦。UI 只消费事件，不直接拼 prompt。

```
src/
  lib/
    tokendance.ts      # 保留；新增 chatStream / signal / usage / cancelled
    sse.ts             # 新增：解析 SSE 数据行
  agent/
    types.ts           # StepId、Step、RunState、Rating、GuardrailHit、RunRecord
    indicators.ts      # 纯函数指标：ma/returns/volatility/maxDrawdown/rsi/momentum
    context.ts         # buildMarketBrief：把 Stock 转成喂给模型的行情摘要
    roles.ts           # 角色定义 + ROLE_COUNT + buildPrompt
    pipeline.ts        # 阶段编排：并行/串行/轮次；abort + 断点续跑；chat 可注入
    guardrails.ts      # 经理 JSON 校验 + 规则型风控 + 兜底评级
    runLog.ts          # 运行记录：内存 + localStorage（try/catch + 容量上限）+ 导出 JSON
  features/
    market/
      Dashboard.tsx    # 保持；行情/图表加“演示行情”标注
      DebateBoard.tsx  # 重写为按阶段分组的辩论剧场
      useAgentRun.ts   # 变薄：只把 pipeline 事件映射为 React state
      RatingCard.tsx   # 新增：评级 + 来源标签 + 护栏命中列表
      UsageBar.tsx     # 新增：调用次数 / tokens / 耗时
    papers/
      PaperLibrary.tsx # 增加数据来源徽标 + 复现实验入口
      ReproExperiment.tsx  # 新增：同标的连跑 N 次，统计评级分布
      paperGenerator.ts    # 从 data/ 移入；输入改为真实 RunRecord[]
  data/
    stocks.ts          # 保持，增加 isDemo: true
    papers.ts          # 改写，见 §8
```

**删除**：`src/layout/*`（含 `layout.css` 的 `@import`）、`src/features/chart/ChartPanel.tsx`、`src/data/agents.ts` 中的全部内容（角色/经理/评级逻辑迁入 `agent/`，`makeMessages` 删除）、依赖 `@mantine/hooks`。**保留 `@mantine/notifications`**，并在 §6 真正使用它，不要删除。

### 1.1 核心类型契约（`agent/types.ts`）

```ts
export type StepId =
  | 'analyst:fundamental' | 'analyst:sentiment' | 'analyst:news' | 'analyst:technical'
  | 'debate:bull' | 'debate:bear' | 'debate:bull:r2' | 'debate:bear:r2'
  | 'risk:aggressive' | 'risk:conservative' | 'risk:neutral'
  | 'manager'

export interface Step {
  id: StepId
  role: string
  phase: 'analyst' | 'debate' | 'risk' | 'manager'
  status: 'pending' | 'running' | 'done' | 'failed'
  text: string
  startedAt?: number
  durationMs?: number
  promptTokens?: number
  completionTokens?: number
  attempt: number
}

export type RatingLevel = '买入' | '增持' | '持有' | '减持' | '卖出'

export interface GuardrailHit {
  id: 'risk-veto' | 'high-vol-cap' | 'low-conf-downgrade' | 'clamp' | 'system-note'
  reason: string
}

export interface Rating {
  level: RatingLevel
  confidence: number
  summary: string
  risks: string[]
  invalidation?: string
  source: 'model' | 'rule-fallback'
  guardrails: GuardrailHit[]
}

export interface RunRecord {
  id: string
  stockId: string
  stockName: string
  rating: Rating
  steps: Step[]
  totalCalls: number
  promptTokens: number
  completionTokens: number
  durationMs: number
  startedAt: number
}
```

## 2. P0：真辩论流水线（`agent/pipeline.ts`）

### 2.1 阶段编排

```
阶段 A  分析（并行）    基本面 / 情绪 / 新闻 / 技术               4 次
阶段 B  辩论（串行）    Round1: 多方→空方；Round2: 多方反驳→空方反驳   4 次
阶段 C  风控（并行）    激进 / 保守 / 中性，读取 A+B                3 次
阶段 D  决策（串行）    基金经理，读取 A+B+C，输出 JSON              1 次
合计 12 次调用（角色数为 9 位分析师/研究员/风控 + 1 位基金经理 = 10 个角色）
```

要求：

1. 每个角色定义 `reads: StepId[]`；`buildPrompt(stock, brief, upstream)` 把上游发言以 `【角色名】内容` 拼进 user message，**后发言者必须能读到前者**。
2. 阶段 A、C 用 `Promise.all` 并行；阶段 B 严格串行。
3. `runPipeline(stock, { signal, resume?: RunRecord, onEvent, chat })`，`chat` 可注入（测试用假实现）：
   - 事件：`step-start | step-delta | step-done | step-error | guardrail | done`。
   - `resume` 时 `status === 'done'` 的 step 直接跳过，仅重新执行失败步及其下游。
4. 每个 step 记录 `startedAt / durationMs / promptTokens / completionTokens / attempt`。
5. 失败策略：单步失败自动重试 1 次（退避 800ms）；仍失败则停止，UI 显示「从第 N 步继续」。余额不足（`isRechargeFailure`）**不自动重试**，直接停并提示充值。

## 3. P0：给模型真实数据与指标

### 3.1 `agent/indicators.ts`（纯函数 + 单测）

至少实现并附测试：`ma(series, n)`、`dailyReturns(series)`、`volatility(returns)`（标准差×√252，返回百分数）、`maxDrawdown(series)`、`rsi(series, 14)`、`momentum(series, n)`。

### 3.2 `agent/context.ts`

`buildMarketBrief(stock)` 返回固定格式文本，**所有角色的 user prompt 必须包含它**：

```
标的：宁德时代（300750）｜数据性质：演示行情，非实时
现价 254.80｜涨跌 -1.24%｜日高 260.30｜日低 251.90｜成交额 41.7亿
近30日：MA5=…｜MA20=…｜20日动量=…%｜年化波动率=…%｜最大回撤=…%｜RSI14=…
关注点：动力电池排产与储能放量
```

技术分析师的 prompt 必须明确要求「至少引用 2 个上述指标数值」，输出中应出现具体指标。

## 4. P0：真流式、取消与断点续跑

### 4.1 流式（`lib/tokendance.ts` + `lib/sse.ts`）

- 新增 `chatStream(messages, { signal, onDelta, maxTokens })`，返回 `{ text, usage }`；请求体 `stream: true, stream_options: { include_usage: true }`；用 `response.body.getReader()` 读取，`sse.ts` 解析 `data:` 行，遇 `[DONE]` 结束。
- **兼容性兜底**：若 SDK 返回的 Response 无 `body`（不支持流式），自动降级为非流式 `callChat`，仍渲染完整文本，并在 UI 显示「流式不可用」提示，不阻断。
- `callChat` 保留非流式，并增加 `signal` 参数透传给 `sdk.fetch`。
- `max_tokens`：分析师 160、辩论 200、风控 160、经理 260。
- **删除 `sleep(revealDelay)` 假延迟**；「辩论速度」下拉改为「每轮辩论回合数：1 / 2」（默认 2）。

### 4.2 取消与竞态（`useAgentRun.ts`）

- 持有唯一 `AbortController`；`reset()`、切换股票、组件卸载都 `abort()`。
- 同时只允许一个运行；`start()` 前先 `abort()` 旧的。
- 用户取消（`AbortError` 或 `signal.reason.code === 'cancelled'`）不显示错误面板；其余错误按 §6.5 分类展示。
- 用 `signal.aborted` 取代旧的 `tokenRef` 防串台逻辑。

## 5. P0：风控护栏与「不伪造」（`agent/guardrails.ts`）

经理改为输出 JSON（平台 `response_format` 不确定，用 prompt 约束 + 容错解析，能剥掉 ```json 代码围栏）：

```json
{"rating":"买入|增持|持有|减持|卖出","confidence":0-100,"summary":"一句话","risks":["…","…"],"invalidation":"什么情况下该判断失效"}
```

规则（全部纯函数、可单测）：

| 规则 | 触发条件 | 动作 |
|---|---|---|
| JSON 解析失败 | 取不到合法 rating | 再请求 1 次「仅输出 JSON」；仍失败 → 规则兜底 |
| 置信度夹紧 | 不在 0–100 | 夹到区间，记 `guardrail: clamp` |
| 风控否决 | 3 名风控中 ≥2 人立场为保守/反对 | 评级最多降到「持有」，记 `guardrail: risk-veto` |
| 波动率上限 | 年化波动率 > 45% | 置信度上限 70，记 `guardrail: high-vol-cap` |
| 极端评级复核 | 评级为买入或卖出且置信度 < 60 | 降一档，记 `guardrail: low-conf-downgrade` |
| 回撤提示 | 最大回撤 > 15% | 在 `risks` 追加系统生成提示，标注「系统规则」 |

**风控立场**：三名风控 prompt 末尾追加一行 `立场：支持|中立|反对`，用正则 `立场：(支持|中立|反对)` 解析，解析不到按「中立」。

**兜底评级**：仅在模型完全不可用时使用，`Rating.source = 'rule-fallback'`；UI 必须显示橙色标签「规则兜底，非模型输出」，并在摘要前加前缀。

**标注与免责**：`Dashboard` 行情卡、走势图标题、市场热度图标题旁加「演示行情」徽标；`stocks.ts` 加 `isDemo: true` 并在文件顶部注释说明；页面底部固定一行「演示行情与模型观点，不构成投资建议」。

## 6. P1：TokenPay 整合深度与稳定性

> **阻断项**：评审图里 TokenPay 的「3 项必做」具体内容看不清。**执行第一步先打开平台文档核对这 3 项，逐项确认后在本文件末尾或 README 的核对表勾选，缺一项会被一票否决。** 以下为已知必须做的部分，不能替代该核对。

1. **APP_PRICING**：收费发布后改为 `true`。集中为 `tokendance.ts` 里的单一开关，调用点不得各自传值。
2. **用量可见**：`UsageBar` 展示调用次数、prompt/completion tokens、总耗时；数据取自流式最后一个 chunk 的 `usage`，缺失则显示「—」，**不得估算后冒充真实值**。
3. **可重试**：§2.1 的断点续跑即为「重试」。余额不足面板按钮文案改为「已充值，从第 N 步继续」，**行为必须与文案一致**。
4. **连接状态**：`checkConnection` 失败用 `Notifications` 给出明确提示（此时 `@mantine/notifications` 被实际使用）；`no_platform` 显示「请通过 TokenDance 托管链接打开」。
5. **错误分类**：`TokenDanceError` 增加 `kind: 'recharge' | 'cancelled' | 'rate_limit' | 'network' | 'server' | 'parse'`，UI 按 `kind` 出不同文案；删除 `PaperLibrary` 中重复的充值正则，统一用 `isRechargeFailure`。
6. **归因**：核对 `index.html` 的 SDK 引入方式与发布后的 APP URL 一致，把发布 URL 写进 README。

## 7. P1：复现性实验（`ReproExperiment.tsx`）——把笑点变成真数据

在「科研论文」页新增面板：选股票 + N（默认 5，最大 10）+ 按钮「跑 N 次」。

- 为控制花费，实验用**精简流水线**：2 个分析师（基本面+技术）+ 多空 1 轮辩论（2 次）+ 经理 = **5 次/轮**。界面上提前显示「预计调用 5×N 次」，点击前二次确认。
- 结果：评级分布条形图（ECharts，复用 `EChart`）、置信度均值±标准差、「评级一致率」。
- 每次运行产出一条 `RunRecord` 存入 `runLog`，可导出 JSON。

这是 TokenPay 调用量的正当来源，也是论文页的真实证据。

## 8. P1：论文页改造

- 三篇静态论文保留，但**删掉所有编造的实验数字**：把「在50次重复实验中，出现了四种评级」等改为「（示意）」，文首加灰色说明「本文为虚构样例，数据不真实」；参考文献不得出现看似真实的出处，统一写「虚构参考文献」或删除。
- 「生成一篇新论文」拆两个入口：
  - **基于真实运行生成**：把 `runLog` 最近 `RunRecord[]`（评级分布、护栏命中、总调用数）作为 JSON 放进 prompt，要求「结果」章节**只引用这些数字**，prompt 明确「不得编造任何数据」；无记录时按钮置灰并提示先跑一次辩论或实验。
  - **随机伪严肃**：保留现有模板与 LLM 路径，但卡片显示「虚构」徽标。
- 所有论文卡片显示数据来源徽标：`真实运行` / `虚构样例`。
- `parsePaperJson` 增加字段长度与类型校验；模板兜底也必须标注「模板生成」。

## 9. P2：工程清理与测试

1. 删除死代码与未用依赖（见 §1）。
2. **文案统一**：把 `App.tsx`、论文里的「15 个专业角色」改为「9 位分析师、研究员与风控 + 1 位基金经理，共 10 个角色、12 次调用」；在 `roles.ts` 导出 `ROLE_COUNT` 供 UI 引用，避免再次漂移。
3. **拆包**：`PaperLibrary`、ECharts 用 `React.lazy` + `Suspense`；先拆包再评估 `build.chunkSizeWarningLimit`，目标主包 < 500KB。
4. **测试**：加 vitest；覆盖 `indicators`、`guardrails`、经理 JSON 解析、`sse`、`pipeline` 断点续跑（注入假 `chat`）。`pipeline` 的 chat 必须可注入，不得在内部直接 import SDK。
5. **可访问性**：`MarketCard` 的 `role=button` 加 `aria-pressed`；`Space` 触发时 `preventDefault()` 避免滚动。
6. **自检契约**：更新 `.sites-check/contract.json`，新增「成功路径」流（`?mock=1` 启用 mock chat，断言出现「基金经理最终评级」）；mock 仅在 `import.meta.env.DEV` 或 `?mock=1` 时生效，并在页面显示「MOCK」角标。
7. **README**：架构图、角色表与调用次数、护栏规则表、复现实验说明、运行方式、AStudio 使用记录、发布 URL、已知限制。

## 10. AStudio 深度（评审 25%，务必留证据）

仓库当前没有 AStudio 使用痕迹，必须补上可核验证据，不要虚构：

1. 新增 `.astudio/` 或 `skills/` 目录，放 1–2 个可复用 Skill：
   - `stock-brief`：输入价格序列，输出指标摘要（对应 §3 的逻辑说明与示例）。
   - `debate-review`：对一次 `RunRecord` 检查「后发言是否引用前发言、是否有数据引用」。
2. 本任务书本身作为 `/init` 级上下文，保留在仓库根目录；README「AStudio 使用记录」一节写明：用了哪些 Skill/MCP、1M 上下文用在何处（如一次性读入全仓库做重构）、哪些步骤由 AStudio 自动完成。
3. **如实说明模型**：当前为 `deepseek-flash-latest`，不要写成 Spark-X2.6 等未选用的模型。
4. 每个 Phase 的 AStudio 会话摘要或截图放入 `docs/astudio-log/`。

## 11. 打磨润色（体验与呈现）

### 11.1 路演第一眼

- 首屏增加「一键演示」按钮：默认选中中芯国际，点击后自动开始辩论。
- 标题下文案压缩为两行：
  > 一群会吵架的 A 股分析师。9 个角色读同一份行情，多空互相反驳，三名风控把关，最后由基金经理拍板。
  > 所有结论附带护栏记录，也可以连跑 N 次，看看 AI 的看法有多稳。
- 删除 Tabs 上方与顶栏重复的「A股多智能体实验室」徽标。

### 11.2 辩论剧场

- 按阶段分组（分析 → 辩论 → 风控 → 决策），每组小标题 + 进度（如 2/4）。
- 发言用真实流式逐字出现；发言中角色显示闪烁光标，等待中显示灰色骨架。
- 辩论用左右气泡（多方左、空方右），第二轮气泡用小字标「回应：看空研究员」。
- 角色徽标统一用 lucide 图标（`TrendingUp / TrendingDown / Shield / Gavel`），按阶段配色。
- 评级卡顶部加 5 档刻度条（卖出←→买入），指针对应评级；护栏命中项以小标签列在下方，悬停显示触发原因。

### 11.3 文案与语气

- 按钮：`开始辩论` → `召集分析师`；`重置` → `清空本次`；`重试` → `从第 N 步继续`。
- 空状态：`点击「召集分析师」，看四位分析师各自开场，再看多空对线。`
- 错误文案按 `kind` 区分，统一为「发生了什么 + 你可以做什么」；不暴露接口原文，原文放入可折叠「技术详情」。
- 论文页保留幽默，但每篇顶部固定灰色说明（虚构/真实）。

### 11.4 视觉

- 保持红涨绿跌；评级色同一套（买入偏红、卖出偏绿），图例中说明，避免误读。
- 走势图加 MA5/MA20 细线与现价标记线，tooltip 中文化。
- 市场热度柱状图按涨跌幅排序，支持点击切换标的。
- 减少卡片嵌套：`Paper` 套 `Paper` 改为分隔线；统一卡片阴影与边框。
- 窄屏：辩论操作行改两行（选项一行、按钮一行），解决「重置按钮贴边」。
- 加 `prefers-reduced-motion` 判断，关闭流式光标动画。

### 11.5 细节

- 页面 `<title>` 随当前标的变化。
- 运行完成后提供「复制结论」：复制「标的、评级、置信度、三条风险、护栏命中、免责声明」的可贴文本。
- 评级卡下方小字显示 `本次共 12 次调用 · X tokens · 耗时 Y 秒`（无 usage 显示「—」）。

## 12. 验收清单（含评审维度自检）

### 12.1 功能验收

- [ ] `npm run build` 与 `npm test` 通过；主包 < 500KB；无 TS 报错。
- [ ] 平台托管环境完整跑通一次辩论，**成功路径**截图存入 `docs/`。
- [ ] 抓日志确认：空方 prompt 含多方发言；风控 prompt 含辩论内容；经理 prompt 含全部观点。
- [ ] 技术分析师输出出现具体指标数值。
- [ ] 人为制造失败（断网/取消授权/mock 余额不足）：只重跑失败步及下游，已完成步骤不重复计费。
- [ ] 评级来源标签在「模型输出 / 规则兜底」两种情况下均正确。
- [ ] 风控否决、波动率上限、低置信度降档三条护栏各有单测。
- [ ] `rg "15 个|15个"` 全仓库为零或与实际一致。
- [ ] 论文页所有实验数字要么来自 `RunRecord`，要么带「虚构」标注。
- [ ] README 含架构图、AStudio 使用记录、发布 URL、已知限制。
- [ ] TokenPay 3 项必做逐项勾选（先查平台文档确认）。

### 12.2 评审维度自检

| 维度 | 必须交出的证据 |
|---|---|
| 场景原创与实用 30% | 真辩论依赖链、真实指标、护栏记录、复现实验 |
| AStudio 深度 25% | Skills/MCP/`/init`/1M 上下文使用记录，`docs/astudio-log/` |
| 技术完成度 25% | 流式、取消、断点续跑、测试、拆分包 |
| 呈现复现 10% / 路演 10% | README、一键演示、成功路径截图、复制结论 |
| A 组时序精算/风控护栏 20% | indicators 单测、guardrails 单测、真实指标引用 |
| TokenPay 真实归因 40% | 一次辩论 12 次调用 + 复现实验 5×N 次调用 |
| TokenPay 整合深度 25% | chat + 流式 + usage + APP_PRICING 开关 + 错误分类 |
| TokenPay 代码质量与稳定性 15% | AbortController、断点续跑、测试 |
| 一票否决 | 无假引文献、无换皮、APP URL 归因正确 |

## 13. 分阶段执行指令（给 AStudio）

每阶段结束**必须**输出：改动文件列表、构建结果、遗留问题。

1. **阶段 1（地基）**：§4 流式 + 取消 + §6.5 错误分类。先换底层，保持 UI 不变能跑。
2. **阶段 2（agent 内核）**：§3 指标与上下文 + §2 流水线 + §5 护栏，同时改 `DebateBoard`、`useAgentRun`、`RatingCard`。
3. **阶段 3（UI 打磨）**：§11.2、§11.3 的剧场与文案，及 `RatingCard`、`UsageBar`。
4. **阶段 4（数据资产）**：§7 复现性实验 + §8 论文页改造。
5. **阶段 5（收尾）**：§9 清理、测试、README，§10 AStudio 证据，§12 验收。

> TokenPay「3 项必做」的核对结果，在阶段 1 开工前先确认并写进 `docs/tokenpay-checklist.md`，不要等到验收才补。

## 14. 升维（stretch，P0/P1 完成后再做，不要抢占 18:30 前的时间）

把故事从「分析一只演示股票」升为「**你自己的持仓投研终端**」：用户上传券商持仓截图 → OCR 提取持仓 → 确认后进真辩论流水线 → 结论交给个人 Agent 长期跟踪。

### 14.1 输入层：截图 OCR（本地跑，不上传原图）

- 新增 `src/agent/ocr.ts`：用浏览器端 OCR（如 tesseract.js）**本地识别**，原图不离开设备；界面明示这一点（截图含账号、余额，隐私是加分项也是路演话术）。
- 只提取持仓表字段：`code / name / quantity / costPrice / price / pnl`；账号、余额、身份证号等字段**识别后直接丢弃并打码**，不存、不传模型。
- OCR 结果先渲染为**可编辑表格**（每格带置信度，低置信度标黄），用户改完点「开始辩论」才进流水线。**禁止 OCR 结果直通模型**：数字读错（0/O、1/7）会让整场辩论在错误数据上成立。
- 若识别不出持仓表 → 明确报错并提供「手动录入持仓」入口；演示数据作为第三选项并保留「演示行情」标注。
- 选股进入流水线时，brief 的数据来源改为「用户截图（已确认）」+ 指标计算结果，注明口径。

### 14.2 输出层：交给个人 Agent（先文件协议，后真连接）

按可实现性分三档，**做到哪档写哪档，不得宣称未实现的能力**：

1. **导出包（必做，半小时）**：`RunRecord` 一键导出为 Markdown + JSON 两种格式（标的、指标、评级、置信度、risks、invalidation、护栏命中、调用/tokens 统计）。个人 Agent 或任何聊天工具都能直接读。
2. **Webhook（进阶）**：若目标个人 Agent（如 Grokbot / 小豆等）有可验证的 HTTP/MCP 接口，配置项里填 URL，运行时 POST 这个导出包，并显示回执；无接口就停在第 1 档，不要为它编造协议。
3. **MCP（最强证据）**：把「触发一次辩论」「读取最近结论」封装成 MCP 工具，让个人 Agent 反过来调用万机。这直接命中 AStudio 深度（MCP 使用记录）。

### 14.3 故事闭环（路演用）

> 券商截图拍下来 → 万机读出你的真实持仓（本地 OCR，不上传）→ 九位角色读着同一份真实数据吵一架 → 风控护栏拦下不负责任的结论 → 结论打包进你的个人 Agent，明天它会提醒你复盘。

这一句解决了原版本最弱的三点：正确性（真数据）、实用性（自己的持仓）、TokenPay 归因（真实工作流自然产生调用，不靠演示数据撑场面）。

### 14.4 红线

- 不得宣称自动下单、不得接交易接口；结论页保留「不构成投资建议」。
- 不得把伪造的「已连接个人 Agent」写进 README/路演；实际做到哪档写哪档。
- OCR 提取的盈亏/成本只用于 brief 展示，不得参与护栏规则计算（口径不可靠），除非用户逐项确认。
