import { describe, expect, it } from 'vitest'
import {
  parseManagerJson,
  parseRiskStance,
  applyGuardrails,
  fallbackRating,
} from '../src/agent/guardrails'
import type { HoldingPosition, Stock } from '../src/types'

function makeStock(series: number[]): Stock {
  return {
    code: '000001',
    name: '测试标的',
    market: 'A股',
    sector: '测试',
    price: series[series.length - 1] ?? 100,
    changePercent: 1,
    high: 110,
    low: 90,
    turnover: '1亿',
    peTtm: '20x',
    focus: '测试',
    catalysts: ['催化1'],
    keyRisks: ['风险1'],
    series,
    dataSource: 'historical-snapshot',
    snapshotDate: '2026-Q4',
    isDemo: false,
  }
}

describe('guardrails', () => {
  it('parseManagerJson strips code fences and parses bullScore/actionPlan', () => {
    const text =
      '```json\n{"rating":"持有","confidence":70,"bullScore":58,"summary":"s","risks":["r"],"actionPlan":{"headline":"观望","entryZone":"95-98","stopLossPrice":"90","takeProfitPrice":"110","maxPositionPct":20}}\n```'
    const parsed = parseManagerJson(text)
    expect(parsed?.level).toBe('持有')
    expect(parsed?.confidence).toBe(70)
    expect(parsed?.bullScore).toBe(58)
    expect(parsed?.actionPlan?.maxPositionPct).toBe(20)
  })

  it('parseManagerJson rejects invalid rating', () => {
    expect(parseManagerJson('{"rating":"乱说","confidence":70}')).toBeNull()
  })

  it('parseRiskStance parses stance and defaults to neutral', () => {
    expect(parseRiskStance('结论\n立场：反对')).toBe('反对')
    expect(parseRiskStance('没有立场行')).toBe('中立')
  })

  it('single chief risk officer veto downgrades buy to 持有 in 5-step committee', () => {
    const stock = makeStock(Array.from({ length: 30 }, (_, i) => 100 + i))
    const rating = applyGuardrails({
      stock,
      riskStances: ['反对'],
      model: { level: '买入', confidence: 80, summary: 's', risks: [] },
    })
    expect(rating.level).toBe('持有')
    expect(rating.guardrails.some((g) => g.id === 'risk-veto')).toBe(true)
  })

  it('position-cap veto fires when user holding exceeds Kelly volatility cap', () => {
    const series = Array.from({ length: 30 }, (_, i) => (i % 2 === 0 ? 100 : 107))
    const stock = makeStock(series)
    const holding: HoldingPosition = {
      code: '000001',
      name: '测试标的',
      currentPrice: 107,
      costPrice: 105,
      positionPct: 60,
      maxDrawdownTolPct: 8,
      dilemma: '重仓要不要加仓',
    }
    const rating = applyGuardrails({
      stock,
      riskStances: ['支持'],
      holding,
      model: { level: '买入', confidence: 82, summary: 's', risks: [] },
    })
    expect(rating.level).toBe('持有')
    expect(rating.guardrails.some((g) => g.id === 'position-cap')).toBe(true)
  })

  it('stop-loss-breach veto blocks buying when user loss exceeds tolerance', () => {
    const stock = makeStock(Array.from({ length: 30 }, () => 88))
    const holding: HoldingPosition = {
      code: '000001',
      name: '测试标的',
      currentPrice: 88,
      costPrice: 100,
      positionPct: 20,
      maxDrawdownTolPct: 8,
      dilemma: '跌破止损线要不要补仓',
    }
    const rating = applyGuardrails({
      stock,
      riskStances: ['支持'],
      holding,
      model: { level: '买入', confidence: 80, summary: 's', risks: [] },
    })
    expect(rating.level).toBe('减持')
    expect(rating.guardrails.some((g) => g.id === 'stop-loss-breach')).toBe(true)
  })

  it('high volatility caps confidence at 70', () => {
    const series = Array.from({ length: 30 }, (_, i) => (i % 2 === 0 ? 100 : 110))
    const stock = makeStock(series)
    const rating = applyGuardrails({
      stock,
      riskStances: ['支持', '中立', '中立'],
      model: { level: '持有', confidence: 90, summary: 's', risks: [] },
    })
    expect(rating.confidence).toBe(70)
    expect(rating.guardrails.some((g) => g.id === 'high-vol-cap')).toBe(true)
  })

  it('low confidence extreme downgrade', () => {
    const stock = makeStock(Array.from({ length: 30 }, (_, i) => 100 + i))
    const rating = applyGuardrails({
      stock,
      riskStances: ['支持', '中立', '中立'],
      model: { level: '买入', confidence: 50, summary: 's', risks: [] },
    })
    expect(rating.level).toBe('增持')
    expect(rating.guardrails.some((g) => g.id === 'low-conf-downgrade')).toBe(true)
  })

  it('fallbackRating is labeled rule-fallback', () => {
    const rating = fallbackRating(makeStock([100]))
    expect(rating.source).toBe('rule-fallback')
  })
})
