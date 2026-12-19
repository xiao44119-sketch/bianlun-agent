import type { HoldingPosition, Stock } from '../types'
import { computeHoldingMetrics, computeIndicators } from './indicators'

export function buildMarketBrief(stock: Stock, holding?: HoldingPosition): string {
  const ind = computeIndicators(stock.series)
  const analog = ind.temporalAnalog
  const isResearch = holding?.intent === 'research' || (holding && holding.positionPct <= 0)
  const sourceLabel =
    stock.dataSource === 'live-quote'
      ? '实时行情'
      : stock.dataSource === 'research-query'
        ? '用户自由提问研判（模型结合自身投研知识 + 下方量化基线推演）'
        : stock.dataSource === 'custom-input'
          ? '用户自定义持仓录入'
          : `真实特征快照（${stock.snapshotDate}）`

  const lines = [
    `【标的档案】${stock.name}（${stock.code} · ${stock.market} · ${stock.sector}）｜来源：${sourceLabel}`,
    `【盘面与估值】参考价 ${stock.price.toFixed(2)}｜涨跌 ${stock.changePercent >= 0 ? '+' : ''}${stock.changePercent.toFixed(2)}%｜日内区间 ${stock.low.toFixed(2)}–${stock.high.toFixed(2)}｜流动性 ${stock.turnover}｜PE(TTM) ${stock.peTtm}`,
    `【0-Token 量化指标】MA5=${ind.ma5}｜MA20=${ind.ma20}｜20日动量=${ind.momentum20}%｜年化波动率=${ind.volatility}%｜最大回撤=${ind.maxDrawdown}%｜RSI14=${ind.rsi14}`,
    `【关键价位与凯利风控】20日支撑=${ind.supportLevel}｜20日压力=${ind.resistanceLevel}｜波动率安全仓位上限=${ind.kellyCapPct}%`,
    `【历史同形态时序推演】当前状态「${analog.regimeLabel}」（匹配 ${analog.sampleCount} 个滚动样本）：T+5 上涨胜率 ${analog.winRate5d}%（中位 ${analog.medianRet5d >= 0 ? '+' : ''}${analog.medianRet5d}%）｜T+20 胜率 ${analog.winRate20d}%（中位 ${analog.medianRet20d >= 0 ? '+' : ''}${analog.medianRet20d}%，区间最大下探 ${analog.worstDd20d}%）`,
    `【核心关注与催化剂】${stock.focus}；要点：${stock.catalysts.join('；')}`,
    `【已知结构风险】${stock.keyRisks.join('；')}`,
  ]

  if (holding) {
    if (isResearch) {
      lines.push(
        `【用户诉求模式】空仓调研 / 标的了解（尚未建仓，重点回答：核心投资逻辑、当前估值赔率、是否适合现在介入/定投、以及首次建仓安全仓位上限 ${ind.kellyCapPct}%）`,
        `【用户原话提问】${holding.userQuery || holding.dilemma}`,
      )
    } else {
      const hm = computeHoldingMetrics(holding, ind)
      lines.push(
        `【用户真实持仓】成本价 ${holding.costPrice.toFixed(2)}｜当前浮盈亏 ${hm.unrealizedPnlPct >= 0 ? '+' : ''}${hm.unrealizedPnlPct}%｜实持仓位 ${holding.positionPct}%（凯利安全上限 ${ind.kellyCapPct}%，${hm.overAllocated ? '⚠️已超配' : '仓位合规'}）｜硬止损线 ${hm.stopLossPrice.toFixed(2)}（容忍 -${holding.maxDrawdownTolPct}%，距止损 ${hm.distanceToStopPct >= 0 ? '+' : ''}${hm.distanceToStopPct}%${hm.stopBreached ? ' ⚠️已击穿止损' : ''}）`,
        `【用户核心纠结】${holding.dilemma}`,
      )
    }
    if (holding.customNews?.trim()) {
      lines.push(`【用户补充真新闻/公告】${holding.customNews.trim().slice(0, 360)}`)
    }
  }

  return lines.join('\n')
}
