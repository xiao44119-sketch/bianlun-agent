import { describe, expect, it } from 'vitest'
import { runRecordToJson, runRecordToMarkdown } from '../src/agent/export'
import type { RunRecord } from '../src/agent/types'

function makeRecord(): RunRecord {
  return {
    id: 'ic-123',
    stockId: '300750',
    stockName: '宁德时代',
    mode: 'committee5',
    holding: {
      code: '300750',
      name: '宁德时代',
      currentPrice: 264.6,
      costPrice: 252.0,
      positionPct: 20,
      maxDrawdownTolPct: 8,
      dilemma: '小赚 5%，要不要加仓？',
    },
    holdingMetrics: {
      unrealizedPnlPct: 5,
      distanceToStopPct: 12.38,
      stopLossPrice: 231.84,
      overAllocated: false,
      stopBreached: false,
    },
    indicators: {
      ma5: 261.2,
      ma20: 256.8,
      momentum20: 3.2,
      volatility: 32.5,
      maxDrawdown: 8.4,
      rsi14: 58.2,
      supportLevel: 250.4,
      resistanceLevel: 264.6,
      kellyCapPct: 22,
      temporalAnalog: {
        regimeLabel: '多头趋势·均线支撑区',
        sampleCount: 16,
        winRate5d: 63,
        medianRet5d: 1.8,
        winRate20d: 71,
        medianRet20d: 4.5,
        worstDd20d: 5.2,
      },
    },
    rating: {
      level: '增持',
      confidence: 72,
      bullScore: 66,
      summary: '多空各有逻辑，风控建议控仓，综合偏积极。',
      actionPlan: {
        headline: '控仓 ≤22%，回踩 255 企稳再加',
        entryZone: '250.40 – 256.80',
        stopLossPrice: '231.84',
        takeProfitPrice: '275.00',
        maxPositionPct: 22,
      },
      scenarios: {
        horizon: '未来 T+5 / T+20 情景推演',
        bull: { prob: 35, targetPrice: '280.00', trigger: '突破前高放量' },
        base: { prob: 45, targetPrice: '252 – 266', trigger: '均线震荡' },
        bear: { prob: 20, targetPrice: '240.00', trigger: '跌破 20 日支撑' },
      },
      risks: ['波动率偏高', '短期回撤风险'],
      invalidation: '跌破 MA20 且动量转负',
      source: 'model',
      guardrails: [{ id: 'high-vol-cap', severity: 'warn', reason: '波动率上限触发' }],
    },
    steps: [],
    totalCalls: 5,
    promptTokens: 820,
    completionTokens: 480,
    durationMs: 5200,
    startedAt: Date.parse('2026-12-19T12:00:00Z'),
  }
}

describe('export', () => {
  it('Markdown 包含持仓、时序回测、盘前情景清单、情景推演与调用统计', () => {
    const md = runRecordToMarkdown(makeRecord())
    expect(md).toContain('# 宁德时代（300750）私人投委会决策卡')
    expect(md).toContain('252.00')
    expect(md).toContain('MA5 / MA20：261.2 / 256.8')
    expect(md).toContain('T+20 胜率 71%')
    expect(md).toContain('投委会终审与盘前情景计划')
    expect(md).toContain('压缩重复上下文')
    expect(md).toContain('硬止损价：231.84')
    expect(md).toContain('最终评级：**增持**')
    expect(md).toContain('置信度 72%')
    expect(md).toContain('high-vol-cap')
    expect(md).toContain('模型调用次数：5')
    expect(md).toContain('不构成投资建议')
  })

  it('JSON 序列化后保留完整 RunRecord 字段', () => {
    const record = makeRecord()
    const parsed = JSON.parse(runRecordToJson(record)) as RunRecord
    expect(parsed.id).toBe('ic-123')
    expect(parsed.mode).toBe('committee5')
    expect(parsed.holding?.costPrice).toBe(252)
    expect(parsed.rating.actionPlan?.stopLossPrice).toBe('231.84')
    expect(parsed.totalCalls).toBe(5)
  })
})
