# Skill: debate-review

## 用途

对一次多智能体辩论的 `RunRecord` 做“真辩论”审计，检查两个硬约束：

1. **后发言是否引用前发言**：每个角色的 prompt 是否读取了前序角色的输出，且发言中出现对前发言的回应。
2. **是否有数据引用**：技术分析师的发言是否引用了行情摘要中的具体指标数值。

## 输入

- `record: RunRecord`：一次完整运行记录，含 `steps`（每个 Step 的 `id / role / phase / text`）与 `rating`。

## 审计步骤

1. 按 `phase` 分组：`analyst → debate → risk → manager`。
2. 检查依赖链：
   - 分析师 `reads: []`，只需输出观点。
   - 看空研究员必须 `reads` 包含看多研究员，且文本中出现“回应/针对/反驳”等回应信号。
   - 第二轮角色必须 `reads` 包含第一轮双方，且文本明确引用对方第二轮论点。
   - 风控 `reads` 应包含分析 + 辩论全部发言。
   - 经理 `reads` 应包含全部前序观点，且输出为 JSON。
3. 检查技术分析师文本中是否出现 `MA5 / MA20 / 动量 / 波动率 / 回撤 / RSI` 中至少 2 个具体数值。
4. 检查 `rating.source` 与 UI 标注是否一致：`model` → 模型输出；`rule-fallback` → 规则兜底。

## 输出

一份结构化审计报告：每项通过/不通过，并引用 `Step.id` 作为证据。发现“9 次互不相关的单轮提问”时判为不通过。

## 对应实现

`src/agent/roles.ts`（角色 `reads` 与 `buildPrompt`）、`src/agent/pipeline.ts`（依赖顺序）、`src/agent/guardrails.ts`（经理 JSON 与来源标注）。
