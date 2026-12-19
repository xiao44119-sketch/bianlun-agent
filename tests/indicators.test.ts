import { describe, expect, it } from 'vitest'
import { ma, dailyReturns, volatility, maxDrawdown, momentum, rsi } from '../src/agent/indicators'

describe('indicators', () => {
  it('ma computes moving average with leading nulls', () => {
    const series = [1, 2, 3, 4, 5]
    const out = ma(series, 3)
    expect(out).toEqual([null, null, 2, 3, 4])
  })

  it('dailyReturns returns pct changes', () => {
    expect(dailyReturns([10, 11, 9])).toEqual([0.1, -2 / 11])
  })

  it('volatility annualizes in percent', () => {
    const series = Array.from({ length: 30 }, (_, i) => (i % 2 === 0 ? 100 : 110))
    const vol = volatility(dailyReturns(series))
    expect(vol).toBeGreaterThan(45)
  })

  it('maxDrawdown computes peak-to-trough', () => {
    expect(maxDrawdown([100, 90, 80, 70, 60])).toBe(40)
  })

  it('momentum computes n-period change', () => {
    expect(momentum([100, 100, 110], 2)).toBe(10)
  })

  it('rsi returns a 0-100 value', () => {
    const series = Array.from({ length: 30 }, (_, i) => 100 + i)
    const r = rsi(series, 14)
    expect(r).toBeGreaterThanOrEqual(0)
    expect(r).toBeLessThanOrEqual(100)
  })
})
