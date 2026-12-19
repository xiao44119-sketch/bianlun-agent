import { useEffect, useState } from 'react'
import { Badge, Button, Divider, Group, Paper, Select, Stack, Tabs, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { Play, Download, Gavel, Shield, TrendingUp, Info } from 'lucide-react'
import { stocks } from '../../data/stocks'
import { SOCIAL_SECURITY_CONTENT, SOCIAL_SECURITY_TOPIC } from '../../data/topics'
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
  analyst: { label: '分析师开场', color: 'indigo', icon: TrendingUp },
  debate: { label: '多空对线', color: 'amber', icon: Gavel },
  risk: { label: '三方风控', color: 'cyan', icon: Shield },
  manager: { label: '基金经理拍板', color: 'green', icon: TrendingUp },
}

const TOPIC_STOCK_INDEX = stocks.findIndex((s) => s.code === '688981')

export function TopicDebate() {
  const [active, setActive] = useState(TOPIC_STOCK_INDEX >= 0 ? TOPIC_STOCK_INDEX : 0)
  const [contentTab, setContentTab] = useState('sop')
  const stock = stocks[active]
  const { run, start, reset } = useAgentRun(stock, 2, SOCIAL_SECURITY_TOPIC)

  useEffect(() => {
    document.title = `${SOCIAL_SECURITY_TOPIC.title} · 万机 Agent`
  }, [])

  const exportRun = (format: 'md' | 'json') => {
    if (!run.record) return
    const filename = exportFilename(run.record, format)
    const text = format === 'md' ? runRecordToMarkdown(run.record) : runRecordToJson(run.record)
    downloadTextFile(filename, text, format === 'md' ? 'text/markdown;charset=utf-8' : 'application/json;charset=utf-8')
    notifications.show({
      color: 'teal',
      title: `已导出 ${format.toUpperCase()}`,
      message: `${filename} 已开始下载，可直接交给个人 Agent 读取。`,
    })
  }

  return (
    <Stack gap="xl">
      <Paper withBorder radius="xl" p="lg">
        <Group justify="space-between" align="flex-start" wrap="wrap" gap="md">
          <div style={{ minWidth: 0 }}>
            <Text fw={800}>{SOCIAL_SECURITY_TOPIC.title}</Text>
            <Text size="sm" c="dimmed" mt={6} style={{ overflowWrap: 'anywhere' }}>
              {SOCIAL_SECURITY_CONTENT.summary}
            </Text>
          </div>
          <Badge color="amber" variant="light" size="lg">专题辩论 · 机制讨论</Badge>
        </Group>

        <Divider my="md" />

        <Group justify="space-between" align="center" wrap="wrap" gap="sm">
          <Select
            size="sm"
            w={180}
            value={stock.code}
            onChange={(v) => {
              const idx = stocks.findIndex((s) => s.code === v)
              if (idx >= 0) setActive(idx)
            }}
            data={stocks.map((s) => ({ value: s.code, label: `${s.name}（${s.code}）` }))}
            aria-label="背景标的"
          />
          <Text size="xs" c="dimmed">
            背景标的仅作讨论对象，不生成买卖指令。
          </Text>
        </Group>

        <Group gap="xs" mt="md" wrap="wrap">
          <Button leftSection={<Play size={16} aria-hidden="true" />} onClick={() => start(true)} disabled={run.state === 'running'}>
            开始专题辩论
          </Button>
          <Button variant="subtle" color="gray" onClick={reset}>
            清空本次
          </Button>
        </Group>

        {run.state === 'running' && (
          <Text size="sm" c="indigo.2" mt="md">
            正在按「分析师 → 多空两轮 → 风控 → 经理」组织辩论，12 次模型调用进行中…
          </Text>
        )}
      </Paper>

      {run.rating && (
        <Paper withBorder radius="xl" p="lg">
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
              <Info size={14} aria-hidden="true" style={{ flexShrink: 0, marginTop: 4 }} />
              <Text size="xs" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
                {SOCIAL_SECURITY_TOPIC.closingNote} 导出包已含评级、指标、护栏记录与调用统计，可交给个人 Agent 读取。
              </Text>
            </Group>
          </Stack>
        </Paper>
      )}

      {run.steps.length > 0 && (
        <Paper withBorder radius="xl" p="lg">
          <Text fw={700} mb="md">辩论过程</Text>
          <Stack gap="md">
            {(['analyst', 'debate', 'risk', 'manager'] as StepPhase[]).map((phase) => {
              const groupSteps = run.steps.filter((s) => s.phase === phase)
              if (groupSteps.length === 0) return null
              const done = groupSteps.filter((s) => s.status === 'done').length
              const meta = phaseMeta[phase]
              const Icon = meta.icon
              return (
                <div key={phase}>
                  <Group gap="xs" mb={6}>
                    <Icon size={14} aria-hidden="true" />
                    <Text size="sm" fw={700} c="dimmed">{meta.label}（{done}/{groupSteps.length}）</Text>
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

      <Paper withBorder radius="xl" p="lg">
        <Text fw={700} mb="sm">专题资料 · SOP / 商业计划书 / FAQ / 路演</Text>
        <Tabs value={contentTab} onChange={(v) => setContentTab(v ?? 'sop')}>
          <Tabs.List>
            <Tabs.Tab value="sop">产品 SOP</Tabs.Tab>
            <Tabs.Tab value="bp">商业计划书</Tabs.Tab>
            <Tabs.Tab value="faq">FAQ</Tabs.Tab>
            <Tabs.Tab value="pitch">路演一页纸</Tabs.Tab>
          </Tabs.List>

          <Tabs.Panel value="sop" pt="md">
            <Text size="sm" c="dimmed" mb="md">从上传截图到复盘的完整路径（含真实持仓、演示、专题三条路径）。</Text>
            <Stack gap="xs">
              {SOCIAL_SECURITY_CONTENT.sop.map((s) => (
                <Group key={s.step} gap="sm" align="flex-start" wrap="nowrap">
                  <Badge color="indigo" variant="light" size="sm" style={{ flexShrink: 0 }}>{s.step}</Badge>
                  <Text size="sm" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{s.detail}</Text>
                </Group>
              ))}
            </Stack>
          </Tabs.Panel>

          <Tabs.Panel value="bp" pt="md">
            <Stack gap="md">
              {SOCIAL_SECURITY_CONTENT.bp.map((b) => (
                <div key={b.title}>
                  <Text fw={700} size="sm">{b.title}</Text>
                  <Text size="sm" c="dimmed" mt={4} style={{ overflowWrap: 'anywhere' }}>{b.body}</Text>
                </div>
              ))}
            </Stack>
          </Tabs.Panel>

          <Tabs.Panel value="faq" pt="md">
            <Stack gap="sm">
              {SOCIAL_SECURITY_CONTENT.faq.map((f) => (
                <div key={f.q}>
                  <Text size="sm" fw={700}>Q：{f.q}</Text>
                  <Text size="sm" c="dimmed" mt={4} style={{ overflowWrap: 'anywhere' }}>{f.a}</Text>
                </div>
              ))}
            </Stack>
          </Tabs.Panel>

          <Tabs.Panel value="pitch" pt="md">
            <Stack gap="xs">
              {SOCIAL_SECURITY_CONTENT.pitch.map((p) => (
                <Text key={p} size="sm" style={{ overflowWrap: 'anywhere' }}>{p}</Text>
              ))}
            </Stack>
          </Tabs.Panel>
        </Tabs>
      </Paper>

      <Text size="xs" c="dimmed" ta="center" style={{ overflowWrap: 'anywhere' }}>
        演示行情与模型观点，机制讨论不构成投资建议。
      </Text>
    </Stack>
  )
}

function TopicStepRow({ step }: { step: Step }) {
  if (step.status === 'pending') {
    return (
      <Group align="flex-start" gap="sm" wrap="nowrap">
        <Badge color={phaseMeta[step.phase].color} variant="light" size="sm" style={{ flexShrink: 0 }}>
          {step.role}
        </Badge>
        <Text size="sm" c="dimmed">等待中…</Text>
      </Group>
    )
  }

  return (
    <Group align="flex-start" gap="sm" wrap="nowrap">
      <Badge color={phaseMeta[step.phase].color} variant="light" size="sm" style={{ flexShrink: 0 }}>
        {step.role}
      </Badge>
      <Text size="sm" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
        {step.text || (step.status === 'running' ? '' : '')}
        {step.status === 'running' && step.text && <span className="debate-cursor" aria-hidden="true">▍</span>}
      </Text>
    </Group>
  )
}
