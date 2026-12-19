import { useEffect, useState } from 'react'
import { Badge, Button, Divider, Group, Paper, Select, Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { Play, Download, Gavel, Shield, TrendingUp, Info } from 'lucide-react'
import { stocks } from '../../data/stocks'
import { SOCIAL_SECURITY_SUMMARY, SOCIAL_SECURITY_TOPIC } from '../../data/topics'
import { useAgentRun } from './useAgentRun'
import { RatingCard } from './RatingCard'
import { UsageBar } from './UsageBar'
import {
  downloadTextFile,
  exportFilename,
  runRecordToJson,
  runRecordToMarkdown,
} from '../../agent/export'
import type { Step, StepPhase } from '../../agent/types'

const phaseMeta: Record<StepPhase, { label: string; color: string; icon: typeof TrendingUp }> = {
  analyst: { label: '分析师立论', color: 'gold', icon: TrendingUp },
  debate: { label: '多空交锋', color: 'red', icon: Gavel },
  risk: { label: '三方风控', color: 'cyan', icon: Shield },
  manager: { label: '主席终审', color: 'teal', icon: TrendingUp },
}

const TOPIC_STOCK_INDEX = stocks.findIndex((s) => s.code === '688981')

export function TopicDebate() {
  const [active, setActive] = useState(TOPIC_STOCK_INDEX >= 0 ? TOPIC_STOCK_INDEX : 0)
  const stock = stocks[active]
  const { run, start, reset } = useAgentRun(stock, 2, SOCIAL_SECURITY_TOPIC)

  useEffect(() => {
    document.title = `宏观专题辩论 · 辩论 Agent`
  }, [])

  const exportRun = (format: 'md' | 'json') => {
    if (!run.record) return
    const filename = exportFilename(run.record, format)
    const text = format === 'md' ? runRecordToMarkdown(run.record) : runRecordToJson(run.record)
    downloadTextFile(filename, text, format === 'md' ? 'text/markdown;charset=utf-8' : 'application/json;charset=utf-8')
    notifications.show({
      color: 'gold',
      title: `已导出 ${format.toUpperCase()}`,
      message: `${filename} 已开始下载。`,
    })
  }

  return (
    <Stack gap="lg">
      <Paper className="ic-panel ic-panel-gold" p="lg">
        <Group justify="space-between" align="flex-start" wrap="wrap" gap="md">
          <div style={{ minWidth: 0 }}>
            <Text fw={800} size="md">{SOCIAL_SECURITY_TOPIC.title}</Text>
            <Text size="sm" c="dimmed" mt={6} style={{ overflowWrap: 'anywhere' }}>
              {SOCIAL_SECURITY_SUMMARY}
            </Text>
          </div>
          <Badge color="gold" variant="light" size="md">宏观议题推演</Badge>
        </Group>

        <Divider my="md" color="rgba(255,255,255,0.08)" />

        <Group justify="space-between" align="center" wrap="wrap" gap="sm">
          <Group gap="sm" align="center" wrap="wrap">
            <Select
              size="sm"
              w={190}
              value={stock.code}
              onChange={(v) => {
                const idx = stocks.findIndex((s) => s.code === v)
                if (idx >= 0) setActive(idx)
              }}
              data={stocks.map((s) => ({ value: s.code, label: `${s.name}（${s.code}）` }))}
              aria-label="参照标的"
            />
            <Text size="xs" c="dimmed">
              参照标的仅作推演语境，不构成个股买卖建议。
            </Text>
          </Group>

          <Group gap="xs" wrap="wrap">
            <Button
              size="sm"
              className="btn-gavel-orbit"
              fw={800}
              leftSection={<Play size={15} aria-hidden="true" />}
              onClick={() => start(true)}
              disabled={run.state === 'running'}
            >
              {run.state === 'running' ? '专题推演中…' : '开始专题辩论'}
            </Button>
            <Button size="sm" variant="subtle" color="gray" onClick={reset}>
              重置
            </Button>
          </Group>
        </Group>

        {run.state === 'running' && (
          <Text size="xs" c="gold.2" mt="md">
            正在按「分析师立论 → 多空两轮交锋 → 三方风控 → 主席终审」实时推演…
          </Text>
        )}
      </Paper>

      {run.rating && (
        <Paper className="ic-panel ic-panel-gold" p="lg">
          <Stack gap="md">
            <RatingCard rating={run.rating} />
            <UsageBar
              totalCalls={run.totalCalls}
              promptTokens={run.promptTokens}
              completionTokens={run.completionTokens}
              durationMs={run.durationMs}
            />
            <Group gap="xs" wrap="wrap">
              <Button size="xs" variant="subtle" color="gray" leftSection={<Download size={14} aria-hidden="true" />} onClick={() => exportRun('md')}>
                导出 Markdown
              </Button>
              <Button size="xs" variant="subtle" color="gray" leftSection={<Download size={14} aria-hidden="true" />} onClick={() => exportRun('json')}>
                导出 JSON
              </Button>
            </Group>
            <Group gap="xs" align="flex-start">
              <Info size={14} aria-hidden="true" style={{ flexShrink: 0, marginTop: 3 }} />
              <Text size="xs" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
                {SOCIAL_SECURITY_TOPIC.closingNote}
              </Text>
            </Group>
          </Stack>
        </Paper>
      )}

      {run.steps.length > 0 && (
        <Paper className="ic-panel" p="lg">
          <Text fw={700} mb="md">完整辩论实录</Text>
          <Stack gap="md">
            {(['analyst', 'debate', 'risk', 'manager'] as StepPhase[]).map((phase) => {
              const groupSteps = run.steps.filter((s) => s.phase === phase)
              if (groupSteps.length === 0) return null
              const done = groupSteps.filter((s) => s.status === 'done').length
              const meta = phaseMeta[phase]
              const Icon = meta.icon
              return (
                <div key={phase}>
                  <Group gap="xs" mb={8}>
                    <Icon size={14} aria-hidden="true" color="#e6b85c" />
                    <Text size="sm" fw={700} c="gold.2">{meta.label}（{done}/{groupSteps.length}）</Text>
                  </Group>
                  <Stack gap="xs">
                    {groupSteps.map((step) => (
                      <TopicStepRow key={step.id} step={step} />
                    ))}
                  </Stack>
                </div>
              )
            })}
          </Stack>
        </Paper>
      )}
    </Stack>
  )
}

function TopicStepRow({ step }: { step: Step }) {
  if (step.status === 'pending') {
    return (
      <div className="action-box">
        <Group align="flex-start" gap="sm" wrap="nowrap">
          <Badge color={phaseMeta[step.phase].color} variant="light" size="sm" style={{ flexShrink: 0 }}>
            {step.role}
          </Badge>
          <Text size="sm" c="dimmed">等待中…</Text>
        </Group>
      </div>
    )
  }

  return (
    <div className="action-box">
      <Group align="flex-start" gap="sm" wrap="nowrap">
        <Badge color={phaseMeta[step.phase].color} variant="light" size="sm" style={{ flexShrink: 0 }}>
          {step.role}
        </Badge>
        <Text size="sm" c="gray.2" style={{ minWidth: 0, overflowWrap: 'anywhere', lineHeight: 1.65 }}>
          {step.text || ''}
          {step.status === 'running' && step.text && <span className="debate-cursor" aria-hidden="true">▍</span>}
        </Text>
      </Group>
    </div>
  )
}
