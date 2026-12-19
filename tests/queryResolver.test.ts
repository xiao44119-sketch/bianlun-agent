import { describe, expect, it } from 'vitest'
import { resolveUserQuery } from '../src/agent/queryResolver'
import { runPipeline } from '../src/agent/pipeline'
import { makeMockChat } from '../src/lib/mockChat'

describe('queryResolver', () => {
  it('「我想了解纳指标普」自动匹配美股双指数且切入空仓调研模式，不误触发持仓超配/止损护栏', async () => {
    const resolved = resolveUserQuery('我想了解纳指标普，现在高估吗适合定投吗？')
    expect(resolved.stock.code).toBe('NDX/SPX')
    expect(resolved.stock.name).toBe('纳指 & 标普 500')
    expect(resolved.intent).toBe('research')
    expect(resolved.holding.positionPct).toBe(0)

    const record = await runPipeline(resolved.stock, {
      holding: resolved.holding,
      onEvent: () => {},
      chat: makeMockChat(resolved.stock, resolved.holding),
    })
    expect(record.totalCalls).toBe(5)
    expect(record.rating.guardrails.some((g) => g.id === 'position-cap')).toBe(false)
    expect(record.rating.guardrails.some((g) => g.id === 'stop-loss-breach')).toBe(false)
    expect(record.rating.summary).toContain('纳指标普')
  })

  it('带成本和仓位的自然语言自动识别为持仓诊断模式并提取数值', () => {
    const resolved = resolveUserQuery('中芯国际 96 块买的，现在仓位 40%，明天要不要减仓？')
    expect(resolved.stock.code).toBe('688981')
    expect(resolved.intent).toBe('holding')
    expect(resolved.holding.costPrice).toBe(96)
    expect(resolved.holding.positionPct).toBe(40)
  })

  it('未在内置库中的任意股票/主题仍可平滑生成自由研判标的直接开辩', () => {
    const resolved = resolveUserQuery('我想了解低空经济 ETF 现在能买吗')
    expect(resolved.intent).toBe('research')
    expect(resolved.stock.dataSource).toBe('research-query')
    expect(resolved.stock.name).toContain('低空经济')
  })
})
