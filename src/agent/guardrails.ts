import type { HoldingPosition, Stock } from '../types'
import { computeHoldingMetrics, computeIndicators } from './indicators'
import type { ActionPlan, GuardrailHit, Rating, RatingLevel, ScenarioMatrix } from './types'

const LEVEL_ORDER: RatingLevel[] = ['买入', '增持', '持有', '减持', '卖出']

function stripFences(text: string): string {
  return text.replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, '').trim()
}

export interface ManagerJson {
  level: RatingLevel
  confidence: number
  bullScore?: number
  summary: string
  risks: string[]
  invalidation?: string
  actionPlan?: ActionPlan
  scenarios?: ScenarioMatrix
}

function defaultBullScore(level: RatingLevel): number {
  switch (level) {
    case '买入': return 78
    case '增持': return 64
    case '持有': return 50
    case '减持': return 34
    case '卖出': return 20
  }
}

export function parseManagerJson(text: string): ManagerJson | null {
  const cleaned = stripFences(text)
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    const raw = JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>
    const level = raw.rating
    if (typeof level !== 'string' || !LEVEL_ORDER.includes(level as RatingLevel)) return null
    const confidence = Number(raw.confidence)
    const rawBull = Number(raw.bullScore)
    const bullScore = Number.isFinite(rawBull)
      ? Math.max(0, Math.min(100, Math.round(rawBull)))
      : defaultBullScore(level as RatingLevel)

    let actionPlan: ActionPlan | undefined
    if (raw.actionPlan && typeof raw.actionPlan === 'object') {
      const ap = raw.actionPlan as Record<string, unknown>
      actionPlan = {
        headline: String(ap.headline ?? ''),
        entryZone: String(ap.entryZone ?? '—'),
        stopLossPrice: String(ap.stopLossPrice ?? '—'),
        takeProfitPrice: String(ap.takeProfitPrice ?? '—'),
        maxPositionPct: Number.isFinite(Number(ap.maxPositionPct)) ? Number(ap.maxPositionPct) : 25,
      }
    }

    let scenarios: ScenarioMatrix | undefined
    if (raw.scenarios && typeof raw.scenarios === 'object') {
      const sc = raw.scenarios as Record<string, unknown>
      const parseBranch = (b: unknown, fbProb: number) => {
        const obj = (b && typeof b === 'object' ? b : {}) as Record<string, unknown>
        return {
          prob: Number.isFinite(Number(obj.prob)) ? Number(obj.prob) : fbProb,
          targetPrice: String(obj.targetPrice ?? '—'),
          trigger: String(obj.trigger ?? '—'),
        }
      }
      scenarios = {
        horizon: String(sc.horizon ?? '未来 T+5 / T+20 情景推演'),
        bull: parseBranch(sc.bull, 30),
        base: parseBranch(sc.base, 45),
        bear: parseBranch(sc.bear, 25),
      }
    }

    return {
      level: level as RatingLevel,
      confidence: Number.isFinite(confidence) ? confidence : 70,
      bullScore,
      summary: typeof raw.summary === 'string' ? raw.summary : '',
      risks: Array.isArray(raw.risks) ? raw.risks.map((r) => String(r)) : [],
      invalidation: typeof raw.invalidation === 'string' ? raw.invalidation : undefined,
      actionPlan,
      scenarios,
    }
  } catch {
    return null
  }
}

export function parseRiskStance(text: string): '支持' | '中立' | '反对' {
  const m = /立场[：:]\s*(支持|中立|反对)/.exec(text)
  return (m?.[1] as '支持' | '中立' | '反对') ?? '中立'
}

export function buildDefaultActionPlan(stock: Stock, holding?: HoldingPosition): ActionPlan {
  const ind = computeIndicators(stock.series)
  const stopP = holding
    ? Number((holding.costPrice * (1 - holding.maxDrawdownTolPct / 100)).toFixed(2))
    : Number((ind.supportLevel * 0.97).toFixed(2))
  const tpP = Number((Math.max(ind.resistanceLevel, stock.price * 1.07)).toFixed(2))
  const entryLow = Number((ind.supportLevel * 1.01).toFixed(2))
  const entryHigh = Number((Math.min(stock.price, ind.ma20 || stock.price)).toFixed(2))
  return {
    headline:
      holding && holding.positionPct > ind.kellyCapPct
        ? `仓位超配，反抽减仓至 ≤${ind.kellyCapPct}%`
        : `控仓 ≤${ind.kellyCapPct}%，严格执行 ${stopP} 硬止损`,
    entryZone: `${Math.min(entryLow, entryHigh).toFixed(2)} – ${Math.max(entryLow, entryHigh).toFixed(2)}`,
    stopLossPrice: `${stopP.toFixed(2)}`,
    takeProfitPrice: `${tpP.toFixed(2)}`,
    maxPositionPct: ind.kellyCapPct,
  }
}

export function buildDefaultScenarios(stock: Stock): ScenarioMatrix {
  const ind = computeIndicators(stock.series)
  const p = stock.price
  return {
    horizon: '未来 T+5 / T+20 量化情景推演',
    bull: {
      prob: Math.max(20, Math.min(55, Math.round(ind.temporalAnalog.winRate20d * 0.6))),
      targetPrice: `${(p * 1.09).toFixed(2)}`,
      trigger: `放量站稳压力位 ${ind.resistanceLevel.toFixed(2)} 上方`,
    },
    base: {
      prob: 45,
      targetPrice: `${ind.supportLevel.toFixed(2)} – ${ind.resistanceLevel.toFixed(2)}`,
      trigger: `围绕 MA20 (${ind.ma20.toFixed(2)}) 区间缩量换手`,
    },
    bear: {
      prob: Math.max(15, 100 - 45 - Math.max(20, Math.min(55, Math.round(ind.temporalAnalog.winRate20d * 0.6)))),
      targetPrice: `${(ind.supportLevel * 0.94).toFixed(2)}`,
      trigger: `有效跌破 20 日支撑 ${ind.supportLevel.toFixed(2)} 且量能放大`,
    },
  }
}

export function fallbackRating(stock: Stock, holding?: HoldingPosition): Rating {
  const p = stock.changePercent
  const level: RatingLevel =
    p > 2.4 ? '买入' : p > 1.2 ? '增持' : p > -0.8 ? '持有' : p > -2.0 ? '减持' : '卖出'
  const confidence =
    p > 2.4 ? 78 : p > 1.2 ? 72 : p > -0.8 ? 66 : p > -2.0 ? 62 : 58
  return {
    level,
    confidence,
    bullScore: defaultBullScore(level),
    summary: '模型暂不可用，以下为系统依据量化指标生成的规则兜底决策（非模型输出）。',
    risks: ['模型服务中断，请以硬止损线与仓位纪律为准'],
    actionPlan: buildDefaultActionPlan(stock, holding),
    scenarios: buildDefaultScenarios(stock),
    source: 'rule-fallback',
    guardrails: [],
  }
}

function downgrade(level: RatingLevel): RatingLevel {
  const i = LEVEL_ORDER.indexOf(level)
  return LEVEL_ORDER[Math.min(LEVEL_ORDER.length - 1, i + 1)]
}

export interface GuardrailInput {
  stock: Stock
  riskStances: ('支持' | '中立' | '反对')[]
  model: ManagerJson
  holding?: HoldingPosition
}

export function applyGuardrails({ stock, riskStances, model, holding }: GuardrailInput): Rating {
  const guardrails: GuardrailHit[] = []
  const risks = [...model.risks]
  const ind = computeIndicators(stock.series)

  let level = model.level
  let confidence = model.confidence
  let bullScore = model.bullScore ?? defaultBullScore(level)
  const actionPlan = model.actionPlan ? { ...model.actionPlan } : buildDefaultActionPlan(stock, holding)
  const scenarios = model.scenarios ?? buildDefaultScenarios(stock)

  if (confidence < 0 || confidence > 100) {
    confidence = Math.max(0, Math.min(100, confidence))
    guardrails.push({
      id: 'clamp',
      severity: 'info',
      reason: `置信度 ${model.confidence} 超出 0–100，已夹紧为 ${confidence}`,
    })
  }

  // 1. 首席风控一票否决（5步模式下 1 名首席风控反对即生效；12步模式下 >=2 名反对生效）
  const opposeCount = riskStances.filter((s) => s === '反对').length
  const vetoTriggered = riskStances.length === 1 ? opposeCount >= 1 : opposeCount >= 2
  if (vetoTriggered && (level === '买入' || level === '增持')) {
    level = '持有'
    bullScore = Math.min(bullScore, 48)
    guardrails.push({
      id: 'risk-veto',
      severity: 'veto',
      reason:
        riskStances.length === 1
          ? '首席风控官投出「反对」否决票，强制封顶评级至「持有」禁止加仓'
          : `${opposeCount} 名风控反对，评级最高降至「持有」`,
    })
  }

  // 2. 真实持仓超配与止损硬刹车（仅针对已有真实持仓；空仓调研模式跳过持仓超配/止损击穿误报）
  const isHoldingActive = Boolean(holding && holding.intent !== 'research' && holding.positionPct > 0)
  if (holding && isHoldingActive) {
    const hm = computeHoldingMetrics(holding, ind)
    if (hm.overAllocated) {
      actionPlan.maxPositionPct = Math.min(actionPlan.maxPositionPct, ind.kellyCapPct)
      if (level === '买入' || level === '增持') {
        level = '持有'
        bullScore = Math.min(bullScore, 46)
      }
      guardrails.push({
        id: 'position-cap',
        severity: 'veto',
        reason: `实持仓位 ${holding.positionPct}% 超过波动率凯利安全上限 ${ind.kellyCapPct}%，强制锁定加仓权限并提示降仓`,
      })
    }

    // 3. 击穿个人硬止损红线刹车
    if (hm.stopBreached) {
      if (level === '买入' || level === '增持') {
        level = '减持'
      }
      bullScore = Math.min(bullScore, 35)
      risks.unshift(`止损红线触发：当前浮亏 ${hm.unrealizedPnlPct}% 已跌破设定容忍线 -${holding.maxDrawdownTolPct}%（止损价 ${hm.stopLossPrice}）`)
      guardrails.push({
        id: 'stop-loss-breach',
        severity: 'veto',
        reason: `当前浮亏 ${hm.unrealizedPnlPct}% 已击穿个人止损线 -${holding.maxDrawdownTolPct}%，禁止补仓摊平`,
      })
    }
  }

  // 4. 高波动率置信度封顶
  if (ind.volatility > 45) {
    confidence = Math.min(confidence, 70)
    guardrails.push({
      id: 'high-vol-cap',
      severity: 'warn',
      reason: `年化波动率 ${ind.volatility}% 超过 45%，置信度上限强制锁定 70%`,
    })
  }

  // 5. 低置信度极端评级自动降档
  if ((level === '买入' || level === '卖出') && confidence < 60) {
    const original = level
    level = downgrade(level)
    guardrails.push({
      id: 'low-conf-downgrade',
      severity: 'warn',
      reason: `${original} 且置信度 ${confidence}% < 60%，自动降一档至「${level}」`,
    })
  }

  // 6. 大回撤追加风险提示
  if (ind.maxDrawdown > 15) {
    risks.push(`系统硬风控：近阶段最大回撤 ${ind.maxDrawdown}% > 15%，严防二次深撤`)
    guardrails.push({
      id: 'system-note',
      severity: 'warn',
      reason: `最大回撤 ${ind.maxDrawdown}% > 15%，追加系统风险提示`,
    })
  }

  return {
    level,
    confidence,
    bullScore,
    summary: model.summary,
    risks,
    invalidation: model.invalidation,
    actionPlan,
    scenarios,
    source: 'model',
    guardrails,
  }
}
