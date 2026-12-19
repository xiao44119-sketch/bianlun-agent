import { describe, expect, it } from 'vitest'
import { COMMITTEE_STEP_DEFS, REPRO_STEP_DEFS, runPipeline } from '../src/agent/pipeline'
import { makeMockChat } from '../src/lib/mockChat'
import type { ChatFn, TopicContext } from '../src/agent/types'
import type { HoldingPosition, Stock } from '../src/types'

const MANAGER_JSON = JSON.stringify({
  rating: '增持',
  confidence: 74,
  bullScore: 66,
  summary: '支撑有效，严守止损与安全仓位上限。',
  actionPlan: {
    headline: '反抽减仓至 20% 以内，严守止损',
    entryZone: '86.00 – 88.50',
    stopLossPrice: '84.50',
    takeProfitPrice: '96.00',
    maxPositionPct: 22,
  },
  scenarios: {
    horizon: '未来 T+5 / T+20 情景推演',
    bull: { prob: 35, targetPrice: '98.00', trigger: '放量突破压力位' },
    base: { prob: 40, targetPrice: '86.00 – 93.00', trigger: '均线缩量震荡' },
    bear: { prob: 25, targetPrice: '82.00', trigger: '有效跌破 20 日支撑' },
  },
  risks: ['高波动快速回撤'],
  invalidation: '连续两日收盘跌破 84.50',
})

function makeStock(): Stock {
  return {
    code: '688981',
    name: '中芯国际',
    market: 'A股',
    sector: '半导体晶圆代工',
    price: 88.4,
    changePercent: 3.18,
    high: 90.8,
    low: 86.2,
    turnover: '16.9亿',
    peTtm: '148x',
    focus: '晶圆代工产能与国产替代',
    catalysts: ['产能利用率回升'],
    keyRisks: ['高估值波动'],
    series: Array.from({ length: 30 }, (_, i) => 80 + i * 0.3),
    dataSource: 'historical-snapshot',
    snapshotDate: '2026-Q4',
    isDemo: false,
  }
}

function makeHolding(): HoldingPosition {
  return {
    code: '688981',
    name: '中芯国际',
    currentPrice: 88.4,
    costPrice: 92.0,
    positionPct: 35,
    maxDrawdownTolPct: 8,
    dilemma: '套了 4% 要不要减仓？',
  }
}

function makeChat(counter: { n: number }): ChatFn {
  return async (messages) => {
    counter.n += 1
    const raw = messages[messages.length - 1]?.content
    const last = typeof raw === 'string' ? raw : ''
    if (last.includes('只输出一个合法 JSON') || last.includes('只输出一个 JSON 对象')) {
      return { text: MANAGER_JSON, usage: { promptTokens: 200, completionTokens: 120 } }
    }
    if (last.includes('首席风控官')) {
      return { text: '仓位偏重，建议降仓。\n立场：中立', usage: { promptTokens: 150, completionTokens: 60 } }
    }
    return { text: '带证据的投委会论点', usage: { promptTokens: 120, completionTokens: 70 } }
  }
}

describe('pipeline', () => {
  it('默认 V2.0 高密度 5 步投委会仅消耗 5 次调用并附带持仓指标与明日行动卡', async () => {
    const counter = { n: 0 }
    const record = await runPipeline(makeStock(), {
      holding: makeHolding(),
      onEvent: () => {},
      chat: makeChat(counter),
    })
    expect(counter.n).toBe(5)
    expect(record.totalCalls).toBe(5)
    expect(record.mode).toBe('committee5')
    expect(record.steps.length).toBe(COMMITTEE_STEP_DEFS.length)
    expect(record.rating.source).toBe('model')
    expect(record.rating.actionPlan?.stopLossPrice).toBe('84.50')
    expect(record.rating.scenarios?.bull.prob).toBe(35)
    expect(record.holdingMetrics?.unrealizedPnlPct).toBeCloseTo(-3.91, 1)
  })

  it('resume skips completed steps and does not re-call chat', async () => {
    const counter = { n: 0 }
    const resume = {
      steps: REPRO_STEP_DEFS.map((d) => ({
        id: d.id,
        role: d.role,
        phase: d.phase,
        status: 'done' as const,
        text: d.id === 'manager' ? MANAGER_JSON : '已生成观点\n立场：中立',
        attempt: 1,
      })),
      totalCalls: 5,
      promptTokens: 100,
      completionTokens: 50,
    }
    const record = await runPipeline(makeStock(), {
      defs: REPRO_STEP_DEFS,
      resume,
      onEvent: () => {},
      chat: makeChat(counter),
    })
    expect(counter.n).toBe(0)
    expect(record.totalCalls).toBe(5)
    expect(record.rating.source).toBe('model')
  })

  it('topic mode runs 12 calls, records topic title and topic-only guardrail', async () => {
    const counter = { n: 0 }
    const topic: TopicContext = {
      title: '测试议题',
      brief: '议题 brief',
      prompts: {},
      closingNote: '议题边界',
    }
    const record = await runPipeline(makeStock(), {
      onEvent: () => {},
      chat: makeChat(counter),
      topic,
    })
    expect(counter.n).toBe(12)
    expect(record.totalCalls).toBe(12)
    expect(record.topic).toBe('测试议题')
    expect(record.rating.guardrails.some((g) => g.id === 'topic-only')).toBe(true)
  })

  it('makeMockChat produces 4 distinct committee arguments and triggers CRO veto on over-allocation', async () => {
    const stock = makeStock()
    const holding = { ...makeHolding(), positionPct: 55 }
    const record = await runPipeline(stock, {
      holding,
      onEvent: () => {},
      chat: makeMockChat(stock, holding),
    })
    const texts = record.steps.filter((s) => s.id !== 'manager').map((s) => s.text)
    expect(new Set(texts).size).toBe(4)
    expect(texts[3]).toContain('立场：反对')
    expect(record.rating.guardrails.some((g) => g.id === 'position-cap')).toBe(true)
  })
})
