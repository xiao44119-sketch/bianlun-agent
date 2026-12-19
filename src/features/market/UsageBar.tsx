import { Badge, Group, Text } from '@mantine/core'

export interface UsageBarProps {
  totalCalls: number
  promptTokens: number
  completionTokens: number
  durationMs: number
}

function fmtTokens(prompt: number, completion: number): string {
  if (!prompt && !completion) return '—'
  return `${prompt + completion}`
}

function fmtDuration(ms: number): string {
  if (!ms) return '—'
  return `${(ms / 1000).toFixed(1)}s`
}

export function UsageBar({ totalCalls, promptTokens, completionTokens, durationMs }: UsageBarProps) {
  const savedPct = totalCalls > 0 && totalCalls < 12 ? Math.round((1 - totalCalls / 12) * 100) : 0
  return (
    <Group
      gap="md"
      wrap="wrap"
      justify="space-between"
      px="sm"
      py={6}
      style={{
        borderRadius: 6,
        background: 'rgba(5, 8, 16, 0.72)',
        border: '1px solid rgba(255,255,255,0.08)',
      }}
    >
      <Group gap="md" wrap="wrap">
        <Text size="xs" c="dimmed" className="mono-num">
          调用 <strong style={{ color: '#fce2a6' }}>{totalCalls || '—'}</strong> 次
        </Text>
        <Text size="xs" c="dimmed" className="mono-num">
          Tokens <strong style={{ color: '#f1f5f9' }}>{fmtTokens(promptTokens, completionTokens)}</strong>
        </Text>
        <Text size="xs" c="dimmed" className="mono-num">
          耗时 <strong style={{ color: '#f1f5f9' }}>{fmtDuration(durationMs)}</strong>
        </Text>
      </Group>
      {savedPct > 0 && (
        <Badge color="teal" variant="light" size="xs">
          相比传统 12 步节省 ~{savedPct}% 调用
        </Badge>
      )}
    </Group>
  )
}
