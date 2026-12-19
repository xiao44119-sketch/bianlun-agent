import { Suspense, lazy } from 'react'
import { Paper } from '@mantine/core'

const EChart = lazy(() => import('./EChart').then((m) => ({ default: m.EChart })))

export interface LazyEChartProps {
  option: import('echarts').EChartsOption
  summary: string
  height?: number
  className?: string
  onClick?: (params: { name?: string }) => void
}

export function LazyEChart(props: LazyEChartProps) {
  return (
    <Suspense
      fallback={
        <Paper withBorder radius="lg" p="lg" style={{ height: props.height ?? 320, display: 'grid', placeItems: 'center' }}>
          图表加载中…
        </Paper>
      }
    >
      <EChart {...props} />
    </Suspense>
  )
}
