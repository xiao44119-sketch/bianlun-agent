# Skill: stock-brief

## 用途

输入一段价格序列（`number[]`），输出喂给模型的行情摘要：MA5、MA20、20 日动量、年化波动率、最大回撤、RSI14，以及“演示行情”标注。

## 输入

- `series: number[]`：价格序列（通常 30 个点）。

## 输出

固定格式文本：

```
标的：…｜数据性质：演示行情，非实时
现价 …｜涨跌 …｜日高 …｜日低 …｜成交额 …
近30日：MA5=…｜MA20=…｜20日动量=…%｜年化波动率=…%｜最大回撤=…%｜RSI14=…
关注点：…
```

## 逻辑

对应 `src/agent/indicators.ts` 与 `src/agent/context.ts` 的纯函数实现，所有函数无副作用、可单测。波动率按标准差 × √252 转百分数；RSI 默认 14 周期。

## 使用

在 AStudio 中读取该 Skill 后，将价格序列交给 `src/agent/context.ts` 的 `buildMarketBrief` 即可得到摘要；不要在 prompt 中手写指标，避免与代码口径不一致。
