import { Badge, Group, Paper, Stack, Text } from '@mantine/core'
import type { Paper as PaperType } from '../../types'

export interface PaperReaderProps {
  paper: PaperType
}

export function PaperReader({ paper }: PaperReaderProps) {
  const isReal = paper.source === 'real'
  return (
    <Paper withBorder radius="xl" p="xl">
      <Text fw={800} lh={1.35} mb="xs">{paper.title}</Text>
      <Text size="sm" c="dimmed" mb="sm">{paper.authors}</Text>
      <Group gap="xs" mb="lg" wrap="wrap">
        {paper.keywords.map((k) => (
          <Badge key={k} variant="light" color="indigo" size="sm">{k}</Badge>
        ))}
        {isReal ? (
          <Badge color="green" variant="light" size="sm">真实运行</Badge>
        ) : (
          <Badge color="gray" variant="light" size="sm">虚构样例</Badge>
        )}
      </Group>

      <Text size="xs" c="dimmed" mb="lg" style={{ overflowWrap: 'anywhere' }}>
        {isReal ? '本文基于万机 Agent 的真实运行记录生成。' : '本文为虚构样例，数据不真实。'}
      </Text>

      <Paper withBorder radius="lg" p="md" mb="lg" style={{ background: 'var(--paper-abstract-bg, rgba(255,255,255,0.04))' }}>
        <Text size="sm" fw={700} mb="xs">摘要</Text>
        <Text size="sm" c="dimmed" style={{ overflowWrap: 'anywhere' }}>{paper.abstract}</Text>
      </Paper>

      <Stack gap="lg">
        {paper.sections.map((section) => (
          <div key={section.heading}>
            <Text fw={700} mb="xs">{section.heading}</Text>
            <Text size="sm" c="dimmed" style={{ overflowWrap: 'anywhere' }}>{section.body}</Text>
          </div>
        ))}
        <div>
          <Text fw={700} mb="xs">参考文献</Text>
          <Stack gap={4}>
            {paper.references.map((ref) => (
              <Text key={ref} size="sm" c="dimmed" style={{ overflowWrap: 'anywhere' }}>· {ref}</Text>
            ))}
          </Stack>
        </div>
      </Stack>
    </Paper>
  )
}
