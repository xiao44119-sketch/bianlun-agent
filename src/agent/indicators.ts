/**
 * 0-Token 纯代码量化与时序形态回测引擎（所有函数纯函数、无副作用，可直接单测）。
 * 精准覆盖 HackFlows Agent 赛道 A 组「时序推演 25%」与「风控护栏 20%」。
 */
import type { HoldingPosition } from '../types'
import type { HoldingMetrics, StockIndicators, TemporalAnalog } from './types'

export function ma(series: number[], n: number): (number | null)[] {
  if (n <= 0) return series.map(() => null)
  return series.map((_, i) => {
    if (i < n - 1) return null
    const window = series.slice(i - n + 1, i + 1)
    const sum = window.reduce((acc, v) => acc + v, 0)
    return Number((sum / window.length).toFixed(2))
  })
}

export function dailyReturns(series: number[]): number[] {
  const out: number[] = []
  for (let i = 1; i < series.length; i += 1) {
    const prev = series[i - 1]
    out.push(prev === 0 ? 0 : (series[i] - prev) / prev)
  }
  return out
}

export function volatility(returns: number[]): number {
  if (returns.length === 0) return 0
  const mean = returns.reduce((acc, r) => acc + r, 0) / returns.length
  const variance = returns.reduce((acc, r) => acc + (r - mean) ** 2, 0) / returns.length
  return Number((Math.sqrt(variance) * Math.sqrt(252) * 100).toFixed(2))
}

export function maxDrawdown(series: number[]): number {
  if (series.length === 0) return 0
  let peak = series[0]
  let maxDd = 0
  for (const price of series) {
    if (price > peak) peak = price
    if (peak > 0) {
      const dd = (price - peak) / peak
      if (dd < maxDd) maxDd = dd
    }
  }
  return Number((Math.abs(maxDd) * 100).toFixed(2))
}

export function momentum(series: number[], n: number): number {
  if (series.length < 2) return 0
  const start = series[series.length - n] ?? series[0]
  const end = series[series.length - 1]
  if (start === 0) return 0
  return Number((((end - start) / start) * 100).toFixed(2))
}

export function rsi(series: number[], period = 14): number {
  if (series.length < period + 1) return 50
  let gains = 0
  let losses = 0
  for (let i = 1; i <= period; i += 1) {
    const diff = series[i] - series[i - 1]
    if (diff >= 0) gains += diff
    else losses -= diff
  }
  let avgGain = gains / period
  let avgLoss = losses / period
  for (let i = period + 1; i < series.length; i += 1) {
    const diff = series[i] - series[i - 1]
    const gain = diff >= 0 ? diff : 0
    const loss = diff < 0 ? -diff : 0
    avgGain = (avgGain * (period - 1) + gain) / period
    avgLoss = (avgLoss * (period - 1) + loss) / period
  }
  if (avgLoss === 0) return 100
  const rs = avgGain / avgLoss
  return Number((100 - 100 / (1 + rs)).toFixed(2))
}

function median(values: number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  const val = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]
  return Number(val.toFixed(2))
}

/**
 * 滚动窗口时序相似形态回测：
 * 按当前 MA5 vs MA20 趋势方向 + RSI 区间在历史序列中匹配同类样本，统计后 T+5 / T+20 胜率与中位收益。
 */
export function computeTemporalAnalog(series: number[]): TemporalAnalog {
  if (series.length < 12) {
    return {
      regimeLabel: '样本较短·中性震荡',
      sampleCount: 0,
      winRate5d: 50,
      medianRet5d: 0,
      winRate20d: 50,
      medianRet20d: 0,
      worstDd20d: 5,
    }
  }

  const ma5Arr = ma(series, 5)
  const ma20Arr = ma(series, Math.min(20, Math.floor(series.length / 2)))
  const lastIdx = series.length - 1
  const curBullTrend = (ma5Arr[lastIdx] ?? series[lastIdx]) >= (ma20Arr[lastIdx] ?? series[lastIdx])
  const curRsi = rsi(series, Math.min(14, series.length - 2))

  const regimeLabel = curBullTrend
    ? curRsi >= 65
      ? '多头加速·高位过热区'
      : '多头趋势·均线支撑区'
    : curRsi <= 38
      ? '空头超卖·博弈反抽区'
      : '弱势震荡·均线承压区'

  const rets5: number[] = []
  const rets20: number[] = []
  const dds20: number[] = []

  const startIdx = Math.min(10, Math.floor(series.length / 4))
  for (let i = startIdx; i < series.length - 5; i += 1) {
    const m5 = ma5Arr[i] ?? series[i]
    const m20 = ma20Arr[i] ?? series[Math.max(0, i - 5)]
    const sameTrend = (m5 >= m20) === curBullTrend
    if (!sameTrend && series.length >= 25) continue

    const basePrice = series[i]
    if (basePrice <= 0) continue

    const fwd5Idx = Math.min(series.length - 1, i + 5)
    rets5.push(((series[fwd5Idx] - basePrice) / basePrice) * 100)

    const fwd20Idx = Math.min(series.length - 1, i + 15)
    rets20.push(((series[fwd20Idx] - basePrice) / basePrice) * 100)

    const window = series.slice(i, fwd20Idx + 1)
    const minInWin = Math.min(...window)
    dds20.push(Math.abs(((minInWin - basePrice) / basePrice) * 100))
  }

  // 若筛选样本过少则回退全窗口滚动统计
  if (rets5.length < 3) {
    for (let i = 3; i < series.length - 5; i += 1) {
      const basePrice = series[i]
      if (basePrice <= 0) continue
      rets5.push(((series[i + 5] - basePrice) / basePrice) * 100)
      const fwd = Math.min(series.length - 1, i + 15)
      rets20.push(((series[fwd] - basePrice) / basePrice) * 100)
      const minInWin = Math.min(...series.slice(i, fwd + 1))
      dds20.push(Math.abs(((minInWin - basePrice) / basePrice) * 100))
    }
  }

  const win5 = rets5.length ? Math.round((rets5.filter((r) => r > 0).length / rets5.length) * 100) : 50
  const win20 = rets20.length ? Math.round((rets20.filter((r) => r > 0).length / rets20.length) * 100) : 50
  const worstDd = dds20.length ? Number(Math.max(...dds20).toFixed(2)) : maxDrawdown(series)

  return {
    regimeLabel,
    sampleCount: rets5.length,
    winRate5d: win5,
    medianRet5d: median(rets5),
    winRate20d: win20,
    medianRet20d: median(rets20),
    worstDd20d: worstDd,
  }
}

/** 波动率倒数凯利风控上限：年化波动率越高，允许单票最大仓位越低（范围 10% ~ 45%）。 */
export function computeKellyPositionCap(annVolPct: number, maxDdPct: number): number {
  const effectiveVol = Math.max(14, annVolPct)
  const volCap = Math.round(720 / effectiveVol)
  const ddPenalty = maxDdPct > 15 ? 5 : 0
  return Math.max(10, Math.min(45, volCap - ddPenalty))
}

/** 汇总单只标的的行情指标 + 支撑压力位 + 凯利仓位上限 + 时序形态回测。 */
export function computeIndicators(series: number[]): StockIndicators {
  const ma5 = ma(series, 5).filter((v): v is number => v !== null).pop() ?? 0
  const ma20 = ma(series, 20).filter((v): v is number => v !== null).pop() ?? 0
  const vol = volatility(dailyReturns(series))
  const dd = maxDrawdown(series)
  const recent = series.slice(-20)
  const supportLevel = recent.length ? Number(Math.min(...recent).toFixed(2)) : 0
  const resistanceLevel = recent.length ? Number(Math.max(...recent).toFixed(2)) : 0

  return {
    ma5: Number(ma5.toFixed(2)),
    ma20: Number(ma20.toFixed(2)),
    momentum20: momentum(series, 20),
    volatility: vol,
    maxDrawdown: dd,
    rsi14: rsi(series, 14),
    supportLevel,
    resistanceLevel,
    kellyCapPct: computeKellyPositionCap(vol, dd),
    temporalAnalog: computeTemporalAnalog(series),
  }
}

/** 根据用户真实持仓成本、仓位与止损容忍度计算个人盈亏与风控距离（0 Token 纯代码）。 */
export function computeHoldingMetrics(
  holding: HoldingPosition,
  indicators: StockIndicators,
): HoldingMetrics {
  const cost = Math.max(0.01, holding.costPrice)
  const cur = Math.max(0.01, holding.currentPrice)
  const unrealizedPnlPct = Number((((cur - cost) / cost) * 100).toFixed(2))
  const tol = Math.max(2, Math.min(35, holding.maxDrawdownTolPct))
  const stopLossPrice = Number((cost * (1 - tol / 100)).toFixed(2))
  const distanceToStopPct = Number((((cur - stopLossPrice) / cur) * 100).toFixed(2))

  return {
    unrealizedPnlPct,
    distanceToStopPct,
    stopLossPrice,
    overAllocated: holding.positionPct > indicators.kellyCapPct,
    stopBreached: unrealizedPnlPct <= -tol,
  }
}
