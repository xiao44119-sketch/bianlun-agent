import { useEffect, useMemo, useState } from 'react'
import { Badge, Grid, Group, Paper, Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import type { EChartsOption } from 'echarts'
import { buildCustomStock, defaultHoldingForStock, dataSourceLabel, stocks } from '../../data/stocks'
import { computeHoldingMetrics, computeIndicators, ma } from '../../agent/indicators'
import { resolveUserQuery } from '../../agent/queryResolver'
import type { HoldingPosition, Stock } from '../../types'
import { HoldingDiagnosticBar } from './HoldingDiagnosticBar'
import { DebateBoard } from './DebateBoard'
import { LazyEChart } from '../chart/LazyEChart'

export interface DashboardProps {
  demoNonce: number
}

export function Dashboard({ demoNonce }: DashboardProps) {
  const [stock, setStock] = useState<Stock>(stocks[0])
  const [holding, setHolding] = useState<HoldingPosition>(() => defaultHoldingForStock(stocks[0]))
  const [launchToken, setLaunchToken] = useState(0)

  const indicators = useMemo(() => computeIndicators(stock.series), [stock.series])
  const holdingMetrics = useMemo(() => computeHoldingMetrics(holding, indicators), [holding, indicators])

  useEffect(() => {
    document.title = `${holding.name}（${holding.code}）· 辩论 Agent 私人投委会`
  }, [holding.name, holding.code])

  useEffect(() => {
    if (demoNonce > 0) {
      setStock(stocks[0])
      setHolding(defaultHoldingForStock(stocks[0]))
      setLaunchToken((n) => n + 1)
    }
  }, [demoNonce])

  const handleSelectPreset = (nextStock: Stock) => {
    setStock(nextStock)
    setHolding(defaultHoldingForStock(nextStock))
  }

  const handleApplyCustomStock = (code: string, name: string, price: number, customNews?: string) => {
    setStock(buildCustomStock({ code, name, currentPrice: price, customNews }))
  }

  const handleSubmitFreeQuery = (query: string) => {
    const resolved = resolveUserQuery(query)
    setStock(resolved.stock)
    setHolding(resolved.holding)
    notifications.show({
      color: resolved.intent === 'research' ? 'cyan' : 'gold',
      title: `已锁定「${resolved.matchedLabel}」`,
      message: '投委会正在针对你的提问即刻开庭辩论…',
    })
    setLaunchToken((n) => n + 1)
    setTimeout(() => {
      document.getElementById('debate-arena-anchor')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 120)
  }

  const isResearchMode = holding.intent === 'research' || holding.positionPct <= 0

  const lineOption = useMemo<EChartsOption>(() => {
    const ma5 = ma(stock.series, 5)
    const ma20 = ma(stock.series, 20)
    const up = stock.changePercent >= 0
    const priceColor = up ? '#ef4444' : '#10b981'
    return {
      backgroundColor: 'transparent',
      grid: { left: 52, right: 24, top: 38, bottom: 32 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(7, 11, 22, 0.94)',
        borderColor: 'rgba(230, 184, 92, 0.45)',
        textStyle: { color: '#f1f5f9', fontSize: 12 },
        valueFormatter: (v) => (v === null || v === undefined ? '—' : `${Number(v).toFixed(2)}`),
      },
      legend: {
        data: ['收盘', 'MA5', 'MA20'],
        top: 2,
        textStyle: { color: '#94a3b8', fontSize: 11 },
      },
      xAxis: {
        type: 'category',
        data: stock.series.map((_, i) => `T-${stock.series.length - 1 - i}`),
        boundaryGap: false,
        axisLine: { lineStyle: { color: 'rgba(148,163,184,0.22)' } },
        axisLabel: { color: '#94a3b8', fontSize: 10 },
      },
      yAxis: {
        type: 'value',
        scale: true,
        min: (v) =>
          Number(
            (
              Math.min(
                v.min,
                isResearchMode ? indicators.supportLevel : Math.min(holdingMetrics.stopLossPrice, holding.costPrice),
              ) * 0.985
            ).toFixed(2),
          ),
        max: (v) =>
          Number(
            (
              Math.max(
                v.max,
                isResearchMode ? indicators.resistanceLevel : Math.max(holding.costPrice, holdingMetrics.stopLossPrice),
              ) * 1.015
            ).toFixed(2),
          ),
        splitLine: { lineStyle: { color: 'rgba(148,163,184,0.08)' } },
        axisLabel: { color: '#94a3b8', fontSize: 10 },
      },
      series: [
        {
          type: 'line',
          name: '收盘',
          data: stock.series,
          smooth: false,
          symbol: 'none',
          lineStyle: { width: 2.5, color: priceColor },
          areaStyle: { opacity: 0.14, color: priceColor },
          markLine: {
            symbol: 'none',
            silent: true,
            label: { fontSize: 10, fontFamily: 'monospace' },
            data: isResearchMode
              ? [
                  {
                    yAxis: indicators.resistanceLevel,
                    label: { formatter: `20日压力 ${indicators.resistanceLevel.toFixed(2)}`, color: '#fce2a6' },
                    lineStyle: { type: 'dashed', width: 1.4, color: '#e6b85c' },
                  },
                  {
                    yAxis: indicators.supportLevel,
                    label: { formatter: `20日支撑 ${indicators.supportLevel.toFixed(2)}`, color: '#7dd3fc' },
                    lineStyle: { type: 'dotted', width: 1.5, color: '#38bdf8' },
                  },
                ]
              : [
                  {
                    yAxis: holding.costPrice,
                    label: { formatter: `我的成本 ${holding.costPrice.toFixed(2)}`, color: '#fce2a6' },
                    lineStyle: { type: 'dashed', width: 1.4, color: '#e6b85c' },
                  },
                  {
                    yAxis: holdingMetrics.stopLossPrice,
                    label: { formatter: `硬止损 ${holdingMetrics.stopLossPrice.toFixed(2)}`, color: '#fca5a5' },
                    lineStyle: { type: 'dotted', width: 1.6, color: '#ef4444' },
                  },
                ],
          },
        },
        {
          type: 'line',
          name: 'MA5',
          data: ma5,
          smooth: true,
          symbol: 'none',
          lineStyle: { width: 1.2, color: '#e6b85c' },
        },
        {
          type: 'line',
          name: 'MA20',
          data: ma20,
          smooth: true,
          symbol: 'none',
          lineStyle: { width: 1.2, color: '#38bdf8' },
        },
      ],
    }
  }, [stock, holding.costPrice, holdingMetrics.stopLossPrice, isResearchMode, indicators.supportLevel, indicators.resistanceLevel])

  const analog = indicators.temporalAnalog

  return (
    <Stack gap="lg">
      <HoldingDiagnosticBar
        presets={stocks}
        stock={stock}
        holding={holding}
        indicators={indicators}
        holdingMetrics={holdingMetrics}
        running={false}
        onSelectPreset={handleSelectPreset}
        onChangeHolding={setHolding}
        onApplyCustomStock={handleApplyCustomStock}
        onSubmitFreeQuery={handleSubmitFreeQuery}
        onLaunchDebate={() => setLaunchToken((n) => n + 1)}
      />

      <Grid id="debate-arena-anchor" gap="lg" align="flex-start">
        {/* 左栏（核心主战场）：5 步异构投委会辩论剧场 + 拔河天平 + 盘前情景行动卡 */}
        <Grid.Col span={{ base: 12, lg: 7 }}>
          <DebateBoard
            stock={stock}
            holding={holding}
            indicators={indicators}
            holdingMetrics={holdingMetrics}
            startToken={launchToken}
          />
        </Grid.Col>

        {/* 右栏：带个人成本线/硬止损线的 K 线轨迹 + 0-Token 时序形态回测 + 基本面真证据 */}
        <Grid.Col span={{ base: 12, lg: 5 }}>
          <Stack gap="md">
            <Paper className="ic-panel" p="md">
              <Group justify="space-between" align="center" mb="xs" wrap="wrap" gap="xs">
                <div>
                  <Text fw={700} size="sm">
                    {holding.name}（{holding.code}）· 45 日走势{isResearchMode ? '与支撑压力' : '与个人风控线'}
                  </Text>
                  <Text size="11px" c="dimmed">
                    {isResearchMode
                      ? '图表已标注 20 日压力线（金虚线）与 20 日支撑线（青点线）'
                      : '图表已标注你的成本线（金虚线）与硬止损红线（红点线）'}
                  </Text>
                </div>
                <Badge color="gold" variant="light" size="xs">
                  {stock.snapshotDate}
                </Badge>
              </Group>

              <LazyEChart
                option={lineOption}
                summary={`${holding.name} 近 45 个交易日收盘走势、MA5/MA20 及个人成本线与硬止损线`}
                height={260}
              />

              <Grid gap="xs" mt="xs">
                <Grid.Col span={4}>
                  <MetricMini label="20日支撑" value={indicators.supportLevel.toFixed(2)} />
                </Grid.Col>
                <Grid.Col span={4}>
                  <MetricMini label="20日压力" value={indicators.resistanceLevel.toFixed(2)} />
                </Grid.Col>
                <Grid.Col span={4}>
                  <MetricMini label="年化波动" value={`${indicators.volatility}%`} tone={indicators.volatility > 40 ? 'warn' : undefined} />
                </Grid.Col>
                <Grid.Col span={4}>
                  <MetricMini label="最大回撤" value={`${indicators.maxDrawdown}%`} tone={indicators.maxDrawdown > 15 ? 'warn' : undefined} />
                </Grid.Col>
                <Grid.Col span={4}>
                  <MetricMini label="RSI14" value={`${indicators.rsi14}`} />
                </Grid.Col>
                <Grid.Col span={4}>
                  <MetricMini label="PE (TTM)" value={stock.peTtm} />
                </Grid.Col>
              </Grid>

              <Text size="10px" c="dimmed" mt="xs" className="mono-num">
                数据口径：{dataSourceLabel(stock)}
              </Text>
            </Paper>

            {/* 0-Token 时序同形态回测卡片（直击 Agent A 组「时序推演 25%」） */}
            <Paper className="ic-panel" p="md">
              <Group justify="space-between" mb="xs">
                <Text fw={700} size="sm">历史同形态时序回测</Text>
                <Badge color="cyan" variant="light" size="xs">{analog.regimeLabel}</Badge>
              </Group>
              <Text size="xs" c="dimmed" mb="sm">
                历史序列中匹配到 <strong style={{ color: '#fce2a6' }}>{analog.sampleCount}</strong> 个相似走势窗口，统计后续表现：
              </Text>
              <Grid gap="xs">
                <Grid.Col span={6}>
                  <div className="action-box">
                    <Text size="10px" c="dimmed" className="mono-num">T+5 上涨胜率 / 中位收益</Text>
                    <Text size="md" fw={800} className="mono-num" c={analog.winRate5d >= 50 ? 'red.4' : 'teal.4'}>
                      {analog.winRate5d}%{' '}
                      <Text span size="xs" c="gray.3">
                        ({analog.medianRet5d >= 0 ? '+' : ''}{analog.medianRet5d}%)
                      </Text>
                    </Text>
                  </div>
                </Grid.Col>
                <Grid.Col span={6}>
                  <div className="action-box">
                    <Text size="10px" c="dimmed" className="mono-num">T+20 胜率 / 区间最大下探</Text>
                    <Text size="md" fw={800} className="mono-num" c={analog.winRate20d >= 50 ? 'red.4' : 'teal.4'}>
                      {analog.winRate20d}%{' '}
                      <Text span size="xs" c="dimmed">
                        (下探 -{analog.worstDd20d}%)
                      </Text>
                    </Text>
                  </div>
                </Grid.Col>
              </Grid>
            </Paper>

            {/* 异构证据档案：催化剂 vs 结构风险（喂给多空双方的真料） */}
            <Paper className="ic-panel" p="md">
              <Text fw={700} size="sm" mb="xs">本场辩论共用事实卷宗</Text>
              <Stack gap="xs">
                <div>
                  <Badge color="red" variant="light" size="xs" mb={4}>多头可用催化剂</Badge>
                  {stock.catalysts.map((c, idx) => (
                    <Text key={idx} size="xs" c="gray.3" mt={2}>• {c}</Text>
                  ))}
                </div>
                <div>
                  <Badge color="teal" variant="light" size="xs" mb={4}>空头可用风险源</Badge>
                  {stock.keyRisks.map((r, idx) => (
                    <Text key={idx} size="xs" c="gray.3" mt={2}>• {r}</Text>
                  ))}
                </div>
              </Stack>
            </Paper>
          </Stack>
        </Grid.Col>
      </Grid>
    </Stack>
  )
}

function MetricMini({ label, value, tone }: { label: string; value: string; tone?: 'warn' }) {
  return (
    <div className="action-box">
      <Text size="10px" c="dimmed" className="mono-num">{label}</Text>
      <Text size="sm" fw={700} className="mono-num" c={tone === 'warn' ? 'red.3' : 'gray.1'}>
        {value}
      </Text>
    </div>
  )
}
