import { useRef, useState } from 'react'
import { Badge, Button, Group, Paper, Select, Stack, Text } from '@mantine/core'
import type { EChartsOption } from 'echarts'
import { stocks } from '../../data/stocks'
import { runPipeline, REPRO_STEP_DEFS } from '../../agent/pipeline'
import { addRunRecord, exportRunLog } from '../../agent/runLog'
import { downloadTextFile } from '../../agent/export'
import type { RunRecord, RatingLevel } from '../../agent/types'
import { LazyEChart } from '../chart/LazyEChart'

const LEVEL_ORDER: RatingLevel[] = ['卖出', '减持', '持有', '增持', '买入']
const MAX_RUNS = 10

export function ReproExperiment() {
  const [stockIndex, setStockIndex] = useState(0)
  const [count, setCount] = useState(5)
  const [running, setRunning] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [progress, setProgress] = useState(0)
  const [records, setRecords] = useState<RunRecord[]>([])
  const [error, setError] = useState<string | null>(null)
  const controllerRef = useRef<AbortController | null>(null)

  const stock = stocks[stockIndex]
  const predictedCalls = count * REPRO_STEP_DEFS.length

  const runExperiment = async () => {
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    setRunning(true)
    setError(null)
    setConfirming(false)
    setProgress(0)
    setRecords([])

    const collected: RunRecord[] = []
    for (let i = 0; i < count; i += 1) {
      if (controller.signal.aborted) break
      try {
        const record = await runPipeline(stock, {
          signal: controller.signal,
          rounds: 1,
          defs: REPRO_STEP_DEFS,
          onEvent: () => {},
        })
        addRunRecord(record)
        collected.push(record)
        setRecords((prev) => [record, ...prev])
        setProgress(i + 1)
      } catch (err) {
        if (controller.signal.aborted) return
        const message = (err as Error).message
        setError(message)
        setRunning(false)
        return
      }
    }
    setRunning(false)
  }

  const stop = () => {
    controllerRef.current?.abort()
    setRunning(false)
    setConfirming(false)
  }

  const distribution = LEVEL_ORDER.map((lv) => ({
    lv,
    count: records.filter((r) => r.rating.level === lv).length,
  }))

  const confidences = records.map((r) => r.rating.confidence)
  const mean = confidences.length ? confidences.reduce((a, b) => a + b, 0) / confidences.length : 0
  const variance = confidences.length
    ? confidences.reduce((a, b) => a + (b - mean) ** 2, 0) / confidences.length
    : 0
  const std = Math.sqrt(variance)
  const mode = distribution.reduce((a, b) => (b.count > a.count ? b : a), { lv: '' as RatingLevel, count: 0 })
  const consistency = records.length ? (mode.count / records.length) * 100 : 0

  const chartOption: EChartsOption = {
    backgroundColor: 'transparent',
    grid: { left: 48, right: 20, top: 24, bottom: 30 },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: 'rgba(7, 11, 22, 0.94)',
      borderColor: 'rgba(230, 184, 92, 0.45)',
      textStyle: { color: '#f1f5f9', fontSize: 12 },
    },
    xAxis: {
      type: 'category',
      data: distribution.map((d) => d.lv),
      axisLabel: { color: '#94a3b8' },
      axisLine: { lineStyle: { color: 'rgba(148,163,184,0.22)' } },
    },
    yAxis: {
      type: 'value',
      name: '次数',
      nameTextStyle: { color: '#94a3b8' },
      axisLabel: { color: '#94a3b8' },
      splitLine: { lineStyle: { color: 'rgba(148,163,184,0.08)' } },
    },
    series: [
      {
        type: 'bar',
        data: distribution.map((d) => d.count),
        barWidth: 34,
        itemStyle: { borderRadius: [6, 6, 0, 0], color: '#e6b85c' },
      },
    ],
  }

  return (
    <Paper className="ic-panel ic-panel-gold" p="lg">
      <Group justify="space-between" align="center" mb="md" wrap="wrap" gap="sm">
        <div>
          <Text fw={800} size="md">多轮评级一致性压测</Text>
          <Text size="xs" c="dimmed" mt={2}>
            对同一标的连续独立跑多轮投委会，统计评级离散度与置信度标准差
          </Text>
        </div>
        <Badge color="gold" variant="light" size="sm">稳定性基准</Badge>
      </Group>

      <Stack gap="sm">
        <Group gap="sm" wrap="wrap" align="flex-end">
          <div>
            <Text size="xs" c="dimmed">标的</Text>
            <Select
              size="sm"
              w={160}
              value={String(stockIndex)}
              onChange={(v) => setStockIndex(Number(v ?? '0'))}
              data={stocks.map((s, i) => ({ value: String(i), label: `${s.name}（${s.code}）` }))}
              aria-label="选择标的"
            />
          </div>
          <div>
            <Text size="xs" c="dimmed">运行次数（最多 {MAX_RUNS}）</Text>
            <Select
              size="sm"
              w={140}
              value={String(count)}
              onChange={(v) => setCount(Math.min(MAX_RUNS, Math.max(1, Number(v ?? '5'))))}
              data={Array.from({ length: MAX_RUNS }, (_, i) => ({ value: String(i + 1), label: `${i +1} 次` }))}
              aria-label="运行次数"
            />
          </div>
          <Text size="sm" c="dimmed">预计调用 {predictedCalls} 次（{REPRO_STEP_DEFS.length} 次/轮）</Text>
        </Group>

        {!running && !confirming && (
          <Group>
            <Button className="btn-gavel-orbit" fw={800} onClick={() => setConfirming(true)} disabled={count <= 0}>
              启动 {count} 轮压测
            </Button>
          </Group>
        )}
        {confirming && (
          <Paper withBorder radius="lg" p="md" style={{ background: 'rgba(245,165,36,0.08)', borderColor: 'rgba(245,165,36,0.3)' }}>
            <Text size="sm" mb="sm">确认跑 {count} 次？预计调用 {predictedCalls} 次，将产生真实模型调用与 Token 消耗。</Text>
            <Group gap="xs">
              <Button size="sm" onClick={runExperiment}>确认运行</Button>
              <Button size="sm" variant="subtle" color="gray" onClick={() => setConfirming(false)}>取消</Button>
            </Group>
          </Paper>
        )}
        {running && (
          <Group gap="xs" wrap="nowrap">
            <Button size="sm" loading variant="light">正在运行（{progress}/{count}）</Button>
            <Button size="sm" variant="subtle" color="gray" onClick={stop}>停止</Button>
          </Group>
        )}

        {error && (
          <Paper withBorder radius="lg" p="md" style={{ background: 'rgba(242,85,90,0.10)', borderColor: 'rgba(242,85,90,0.35)' }}>
            <Text size="sm" fw={700} c="red.3">实验失败</Text>
            <Text size="sm" c="dimmed" mt={4} style={{ overflowWrap: 'anywhere' }}>{error}</Text>
          </Paper>
        )}

        {records.length > 0 && (
          <Stack gap="md">
            <Text size="sm" fw={700}>评级分布</Text>
            <LazyEChart option={chartOption} summary={`${stock.name} 复现实验评级分布`} height={260} />
            <Group gap="md" wrap="wrap">
              <Text size="sm">置信度均值：<strong>{mean.toFixed(1)}</strong></Text>
              <Text size="sm">标准差：<strong>{std.toFixed(1)}</strong></Text>
              <Text size="sm">评级一致率：<strong>{consistency.toFixed(0)}%</strong></Text>
            </Group>
            <Group gap="xs">
              <Button size="xs" variant="subtle" color="gray" onClick={() => void navigator.clipboard?.writeText(exportRunLog())}>复制运行日志</Button>
              <Button size="xs" variant="subtle" color="gray" onClick={() => {
                const stamp = new Date().toISOString().slice(0, 10)
                downloadTextFile(`bianlun-run-log-${stamp}.json`, exportRunLog(), 'application/json;charset=utf-8')
              }}>导出 JSON</Button>
            </Group>
          </Stack>
        )}
      </Stack>
    </Paper>
  )
}
