import { useEffect, useRef } from 'react'
import * as echarts from 'echarts/core'
import { BarChart, LineChart, RadarChart } from 'echarts/charts'
import { AriaComponent, GridComponent, LegendComponent, MarkLineComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { EChartsOption } from 'echarts'

echarts.use([BarChart, LineChart, RadarChart, AriaComponent, GridComponent, LegendComponent, MarkLineComponent, TooltipComponent, CanvasRenderer])

export interface EChartProps {
  option: EChartsOption
  summary: string
  height?: number
  className?: string
  onClick?: (params: { name?: string }) => void
}

export function EChart({ option, summary, height = 320, className = '', onClick }: EChartProps) {
  const ref = useRef<HTMLDivElement>(null)
  const chartRef = useRef<ReturnType<typeof echarts.init> | null>(null)

  useEffect(() => {
    if (!ref.current) return
    const chart = echarts.init(ref.current)
    chartRef.current = chart
    const observer = new ResizeObserver(() => chart.resize())
    observer.observe(ref.current)
    if (onClick) chart.on('click', (params: { name?: string }) => onClick(params))
    return () => {
      observer.disconnect()
      chart.dispose()
      chartRef.current = null
    }
  }, [onClick])

  useEffect(() => {
    if (!chartRef.current) return
    chartRef.current.setOption(option, true)
  }, [option])

  return (
    <div
      ref={ref}
      className={`echart ${className}`.trim()}
      role="img"
      aria-label={summary}
      style={{ width: '100%', height }}
    />
  )
}
