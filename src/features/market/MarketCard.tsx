import { Group, Paper, Text } from '@mantine/core'
import type { Stock } from '../../types'

export interface MarketCardProps {
  stock: Stock
  active: boolean
  onSelect: () => void
}

export function MarketCard({ stock, active, onSelect }: MarketCardProps) {
  const up = stock.changePercent >= 0
  return (
    <Paper
      withBorder
      radius="lg"
      p="md"
      className="market-card"
      data-active={active || undefined}
      onClick={onSelect}
      role="button"
      tabIndex={0}
      aria-pressed={active}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelect()
        }
      }}
    >
      <Group justify="space-between" wrap="nowrap">
        <div style={{ minWidth: 0 }}>
          <Text fw={700} style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{stock.name}</Text>
          <Text size="xs" c="dimmed" truncate>{stock.code}</Text>
        </div>
        <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
          <Text fw={700} lh={1.1} c={up ? 'red.6' : 'teal.7'}>
            {stock.price.toFixed(2)}
          </Text>
          <Text size="xs" c={up ? 'red.6' : 'teal.7'}>
            {up ? '+' : ''}{stock.changePercent.toFixed(2)}%
          </Text>
        </div>
      </Group>
    </Paper>
  )
}
