import { useMemo, useState, type ReactNode } from 'react'
import { Button, Group, Paper, ScrollArea, Stack, Text, UnstyledButton, Badge } from '@mantine/core'
import type { Paper as PaperType } from '../../types'
import { papers as seedPapers } from '../../data/papers'
import { generatePaperAsync, generatePaperFromRuns } from '../../data/paperGenerator'
import { getRunLog } from '../../agent/runLog'
import { isRechargeFailure } from '../../lib/tokendance'
import { PaperReader } from './PaperReader'
import { ReproExperiment } from './ReproExperiment'

export function PaperLibrary() {
  const [papers, setPapers] = useState<PaperType[]>(seedPapers)
  const [selectedId, setSelectedId] = useState<string | null>(seedPapers[0]?.id ?? null)
  const [randomGenerating, setRandomGenerating] = useState(false)
  const [realGenerating, setRealGenerating] = useState(false)
  const [genError, setGenError] = useState<{ message: string; recharge: boolean } | null>(null)

  const selected = useMemo(
    () => papers.find((p) => p.id === selectedId) ?? null,
    [papers, selectedId],
  )

  const runReal = async () => {
    const records = getRunLog()
    if (records.length === 0) return
    setRealGenerating(true)
    setGenError(null)
    try {
      const paper = await generatePaperFromRuns(records)
      setPapers((prev) => [paper, ...prev])
      setSelectedId(paper.id)
    } catch (error) {
      const message = (error as Error).message
      setGenError({ message, recharge: isRechargeFailure(error) })
    } finally {
      setRealGenerating(false)
    }
  }

  const runRandom = async () => {
    setRandomGenerating(true)
    setGenError(null)
    try {
      const paper = await generatePaperAsync()
      setPapers((prev) => [paper, ...prev])
      setSelectedId(paper.id)
    } catch (error) {
      const message = (error as Error).message
      setGenError({ message, recharge: isRechargeFailure(error) })
    } finally {
      setRandomGenerating(false)
    }
  }

  return (
    <Stack gap="xl">
      <PaperReader paper={selected ?? seedPapers[0]} />

      <ReproExperiment />

      <PaperWithScroll>
        <Group justify="space-between" align="center" mb="sm" wrap="wrap" gap="sm">
          <Text fw={700}>论文索引</Text>
          <Group gap="xs" wrap="wrap">
            <Button
              size="sm"
              variant="light"
              onClick={runReal}
              loading={realGenerating}
              disabled={getRunLog().length === 0}
            >
              基于真实运行生成
            </Button>
            <Button size="sm" onClick={runRandom} loading={randomGenerating}>随机伪严肃</Button>
          </Group>
        </Group>

        {getRunLog().length === 0 && (
          <Text size="xs" c="dimmed" mb="sm">暂无真实运行记录，先跑一次辩论或复现实验，再生成真实论文。</Text>
        )}

        {genError && (
          <Paper withBorder radius="lg" p="md" mb="sm" style={{ background: 'rgba(242,85,90,0.10)', borderColor: 'rgba(242,85,90,0.35)' }}>
            <Text size="sm" fw={700} c="red.3">{genError.recharge ? 'Token 余额不足' : '论文生成失败'}</Text>
            <Text size="sm" c="dimmed" mt={4} style={{ overflowWrap: 'anywhere' }}>{genError.message}</Text>
            {genError.recharge && (
              <Text size="xs" c="dimmed" mt={6}>充值到账后点击按钮重试。</Text>
            )}
          </Paper>
        )}

        <Stack gap="xs">
          {papers.map((p) => {
            const isSelected = p.id === selectedId
            return (
              <UnstyledButton
                key={p.id}
                className={isSelected ? 'paper-index-item is-active' : 'paper-index-item'}
                onClick={() => setSelectedId(p.id)}
              >
                <Group gap="xs" justify="space-between" align="flex-start" wrap="nowrap">
                  <Text
                    size="sm"
                    fw={isSelected ? 600 : 500}
                    style={{ display: 'block', whiteSpace: 'normal', overflowWrap: 'anywhere', minWidth: 0 }}
                  >
                    {p.title}
                  </Text>
                  <Badge
                    size="sm"
                    variant={p.source === 'real' ? 'filled' : 'light'}
                    color={p.source === 'real' ? 'green' : 'gray'}
                    style={{ flexShrink: 0 }}
                  >
                    {p.source === 'real' ? '真实运行' : '虚构样例'}
                  </Badge>
                </Group>
              </UnstyledButton>
            )
          })}
        </Stack>
      </PaperWithScroll>
    </Stack>
  )
}

function PaperWithScroll({ children }: { children: ReactNode }) {
  return (
    <ScrollArea offsetScrollbars style={{ minHeight: 0 }}>
      <div style={{ padding: '1rem 1.25rem' }}>{children}</div>
    </ScrollArea>
  )
}
