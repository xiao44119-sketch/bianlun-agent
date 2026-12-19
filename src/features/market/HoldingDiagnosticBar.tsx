import { useRef, useState } from 'react'
import {
  Badge,
  Button,
  Grid,
  Group,
  NumberInput,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Textarea,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { Camera, Gavel, MessageSquarePlus, Send, ShieldAlert, SlidersHorizontal, Sparkles } from 'lucide-react'
import type { HoldingPosition, Stock } from '../../types'
import type { HoldingMetrics, StockIndicators } from '../../agent/types'
import { parseHoldingScreenshot } from '../../agent/ocrHolding'
import { QUICK_RESEARCH_PROMPTS } from '../../agent/queryResolver'
import { soundFx } from '../../lib/soundFx'

export interface HoldingDiagnosticBarProps {
  presets: Stock[]
  stock: Stock
  holding: HoldingPosition
  indicators: StockIndicators
  holdingMetrics: HoldingMetrics
  running: boolean
  onSelectPreset: (stock: Stock) => void
  onChangeHolding: (next: HoldingPosition) => void
  onApplyCustomStock: (code: string, name: string, price: number, customNews?: string) => void
  onSubmitFreeQuery: (query: string) => void
  onLaunchDebate: () => void
}

export function HoldingDiagnosticBar({
  presets,
  stock,
  holding,
  indicators,
  holdingMetrics,
  running,
  onSelectPreset,
  onChangeHolding,
  onApplyCustomStock,
  onSubmitFreeQuery,
  onLaunchDebate,
}: HoldingDiagnosticBarProps) {
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [parsingImg, setParsingImg] = useState(false)
  const [showExtraNews, setShowExtraNews] = useState(false)
  const [freeQuery, setFreeQuery] = useState('')
  const isResearchMode = holding.intent === 'research' || holding.positionPct <= 0

  const fireFreeQuery = (rawText?: string) => {
    const q = (rawText ?? freeQuery).trim()
    if (!q) {
      notifications.show({
        color: 'gold',
        title: '请先输入想了解的标的或问题',
        message: '例如：「我想了解纳指标普，现在估值偏高吗还适合定投吗？」',
      })
      return
    }
    setFreeQuery(q)
    soundFx.playGavelStrike()
    onSubmitFreeQuery(q)
  }

  const handleUpload = async (file: File | null | undefined) => {
    if (!file) return
    setParsingImg(true)
    try {
      const { dataUrl, parsed } = await parseHoldingScreenshot(file, {
        code: stock.code,
        name: stock.name,
        price: stock.price,
      })
      const nextCode = parsed.code || holding.code
      const nextName = parsed.name || holding.name
      const nextCur = parsed.currentPrice || holding.currentPrice
      const nextCost = parsed.costPrice || holding.costPrice
      const nextPos = parsed.positionPct || holding.positionPct

      onApplyCustomStock(nextCode, nextName, nextCur, holding.customNews)
      onChangeHolding({
        ...holding,
        code: nextCode,
        name: nextName,
        currentPrice: nextCur,
        costPrice: nextCost,
        positionPct: nextPos,
        screenshotDataUrl: dataUrl,
      })
      notifications.show({
        color: 'gold',
        title: parsed.method === 'vision-api' ? '持仓截图识别完成' : '持仓截图已载入作战室',
        message: parsed.note,
      })
    } catch (e) {
      notifications.show({
        color: 'red',
        title: '截图读取失败',
        message: e instanceof Error ? e.message : '请换一张清晰 PNG/JPG 截图重试',
      })
    } finally {
      setParsingImg(false)
    }
  }

  return (
    <Paper className="ic-panel ic-panel-gold" p="lg">
      <Stack gap="md">
        <Group justify="space-between" align="center" wrap="wrap" gap="sm">
          <div>
            <Group gap="xs" align="center">
              <Badge color={isResearchMode ? 'cyan' : 'gold'} variant="light" size="sm">
                {isResearchMode ? 'STEP 01 · FREE RESEARCH' : 'STEP 01 · REAL POSITION'}
              </Badge>
              <Text fw={700} size="md">
                {isResearchMode ? '自由提问研判 & 持仓诊断台' : '自由提问 & 我的真实持仓诊断台'}
              </Text>
            </Group>
            <Text size="xs" c="dimmed" mt={2}>
              直接打字问任何股票/美股指数（如「我想了解纳指标普」）立即开辩；也可上传持仓截图或填入成本仓位做硬风控审理
            </Text>
          </div>
          <Button
            size="md"
            className="btn-gavel-orbit"
            fw={800}
            leftSection={<Gavel size={16} />}
            loading={running}
            onClick={() => {
              soundFx.playGavelStrike()
              onLaunchDebate()
            }}
          >
            敲槌开庭 · 5步高密度辩论
          </Button>
        </Group>

        {/* 一句话自由描述开辩框（不用拍照、不用填表，打字按 Enter 立刻开辩！） */}
        <div
          style={{
            padding: '12px 14px',
            borderRadius: 10,
            border: '1px solid rgba(230, 184, 92, 0.42)',
            background: 'linear-gradient(110deg, rgba(230, 184, 92, 0.08), rgba(7, 11, 22, 0.92) 60%)',
          }}
        >
          <Group gap={6} mb={6} justify="space-between" wrap="wrap">
            <Group gap={6}>
              <MessageSquarePlus size={14} color="#e6b85c" />
              <Text size="xs" fw={800} c="gold.2" className="mono-num">
                FREE ASK // 想了解任何股票、指数或赛道？直接打字，立刻开庭辩论
              </Text>
            </Group>
            <Badge size="xs" color={isResearchMode ? 'cyan' : 'gold'} variant="outline">
              {isResearchMode ? `当前：空仓调研 · ${stock.name}` : `当前：持仓诊断 · ${stock.name}`}
            </Badge>
          </Group>

          <Group gap="xs" align="stretch" wrap="nowrap">
            <TextInput
              id="freeQueryInput"
              flex={1}
              size="sm"
              placeholder="例如：我想了解纳指标普，现在估值偏高吗还能定投吗？ / 英伟达 NVDA 现在能上车吗？"
              value={freeQuery}
              onChange={(e) => setFreeQuery(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  fireFreeQuery()
                }
              }}
            />
            <Button
              size="sm"
              color="gold"
              c="dark.9"
              fw={800}
              rightSection={<Send size={14} />}
              onClick={() => fireFreeQuery()}
              style={{ flexShrink: 0 }}
            >
              直接开辩
            </Button>
          </Group>

          <Group gap={6} mt={8} wrap="wrap">
            <Text size="11px" c="dimmed">热门直达：</Text>
            {QUICK_RESEARCH_PROMPTS.map((item) => (
              <Button
                key={item.label}
                size="compact-xs"
                variant="light"
                color="gray"
                onClick={() => fireFreeQuery(item.query)}
                style={{ border: '1px solid rgba(255,255,255,0.08)', fontWeight: 600 }}
              >
                {item.label}
              </Button>
            ))}
          </Group>
        </div>

        {/* 6 大真实历史快照标的一键切换 */}
        <SimpleGrid cols={{ base: 2, sm: 3, lg: 6 }} spacing="xs">
          {presets.map((item) => {
            const active = item.code === stock.code && stock.dataSource !== 'custom-input'
            const up = item.changePercent >= 0
            return (
              <button
                key={item.code}
                type="button"
                className="ticker-pill"
                data-active={active || undefined}
                onClick={() => {
                  soundFx.playTick()
                  onSelectPreset(item)
                }}
              >
                <Group justify="space-between" gap={4} wrap="nowrap">
                  <Text size="xs" fw={700} truncate>{item.name}</Text>
                  <Text size="xs" className="mono-num" c={up ? 'red.4' : 'teal.4'}>
                    {up ? '+' : ''}{item.changePercent.toFixed(2)}%
                  </Text>
                </Group>
                <Group justify="space-between" gap={4} mt={2} wrap="nowrap">
                  <Text size="10px" c="dimmed" className="mono-num">{item.code}</Text>
                  <Text size="xs" fw={700} className="mono-num">{item.price.toFixed(2)}</Text>
                </Group>
              </button>
            )
          })}
        </SimpleGrid>

        {/* 左：真实持仓截图上传 ｜ 右：任意股票 + 真实成本/仓位/纠结录入 */}
        <Grid gap="md" align="stretch">
          <Grid.Col span={{ base: 12, md: 4 }}>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => handleUpload(e.target.files?.[0])}
            />
            <div
              className="screenshot-drop"
              role="button"
              tabIndex={0}
              onClick={() => fileRef.current?.click()}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') fileRef.current?.click() }}
            >
              {holding.screenshotDataUrl && <img src={holding.screenshotDataUrl} alt="已上传持仓截图" />}
              <div className="screenshot-drop-inner">
                <Camera size={22} color="#e6b85c" style={{ marginBottom: 4 }} />
                <Text size="xs" fw={700} c="gold.2">
                  {parsingImg
                    ? '正在解析持仓截图…'
                    : holding.screenshotDataUrl
                      ? '持仓截图已载入 · 点击更换'
                      : '上传券商持仓截图（可选）'}
                </Text>
                <Text size="11px" c="dimmed" mt={2}>
                  支持同花顺 / 东财 / 富途截图 · 托管环境自动 OCR
                </Text>
              </div>
            </div>
          </Grid.Col>

          <Grid.Col span={{ base: 12, md: 8 }}>
            <Stack gap="xs">
              <Grid gap="xs">
                <Grid.Col span={{ base: 6, sm: 3 }}>
                  <TextInput
                    size="xs"
                    label="股票代码"
                    value={holding.code}
                    onChange={(e) => {
                      const code = e.currentTarget.value
                      onChangeHolding({ ...holding, code })
                      onApplyCustomStock(code, holding.name, holding.currentPrice, holding.customNews)
                    }}
                    placeholder="如 688981 / NVDA"
                  />
                </Grid.Col>
                <Grid.Col span={{ base: 6, sm: 3 }}>
                  <TextInput
                    size="xs"
                    label="股票名称"
                    value={holding.name}
                    onChange={(e) => {
                      const name = e.currentTarget.value
                      onChangeHolding({ ...holding, name })
                      onApplyCustomStock(holding.code, name, holding.currentPrice, holding.customNews)
                    }}
                    placeholder="如 中芯国际"
                  />
                </Grid.Col>
                <Grid.Col span={{ base: 4, sm: 2 }}>
                  <NumberInput
                    size="xs"
                    label="当前价"
                    value={holding.currentPrice}
                    min={0.1}
                    decimalScale={2}
                    hideControls
                    onChange={(v) => {
                      const cur = Number(v) || 0.1
                      onChangeHolding({ ...holding, currentPrice: cur })
                      onApplyCustomStock(holding.code, holding.name, cur, holding.customNews)
                    }}
                  />
                </Grid.Col>
                <Grid.Col span={{ base: 4, sm: 2 }}>
                  <NumberInput
                    size="xs"
                    label="我的成本价"
                    value={holding.costPrice}
                    min={0.1}
                    decimalScale={2}
                    hideControls
                    onChange={(v) => onChangeHolding({ ...holding, costPrice: Number(v) || 0.1 })}
                  />
                </Grid.Col>
                <Grid.Col span={{ base: 4, sm: 2 }}>
                  <NumberInput
                    size="xs"
                    label="实持仓位 %"
                    value={holding.positionPct}
                    min={1}
                    max={100}
                    suffix="%"
                    hideControls
                    onChange={(v) => onChangeHolding({ ...holding, positionPct: Math.max(1, Math.min(100, Number(v) || 10)) })}
                  />
                </Grid.Col>
              </Grid>

              <Grid gap="xs" align="flex-end">
                <Grid.Col span={{ base: 12, sm: 9 }}>
                  <TextInput
                    size="xs"
                    label="你此刻最纠结的决策问题（多空必须直面回答）"
                    value={holding.dilemma}
                    onChange={(e) => onChangeHolding({ ...holding, dilemma: e.currentTarget.value })}
                    placeholder="例如：套了 4% 且仓位偏重，明天高开要不要先减一半？"
                  />
                </Grid.Col>
                <Grid.Col span={{ base: 12, sm: 3 }}>
                  <NumberInput
                    size="xs"
                    label="最大止损容忍 %"
                    value={holding.maxDrawdownTolPct}
                    min={2}
                    max={30}
                    suffix="%"
                    hideControls
                    onChange={(v) =>
                      onChangeHolding({ ...holding, maxDrawdownTolPct: Math.max(2, Math.min(30, Number(v) || 8)) })
                    }
                  />
                </Grid.Col>
              </Grid>

              <Group justify="space-between" align="center">
                <Button
                  size="compact-xs"
                  variant="subtle"
                  color="gray"
                  leftSection={<SlidersHorizontal size={12} />}
                  onClick={() => setShowExtraNews((v) => !v)}
                >
                  {showExtraNews ? '收起真实新闻/公告投喂区' : '+ 粘贴最新新闻/财报原文（给多空喂真料）'}
                </Button>
                <Text size="11px" c="dimmed" className="mono-num">
                  数据源：{stock.snapshotDate} · 0-Token 量化预检已激活
                </Text>
              </Group>

              {showExtraNews && (
                <Textarea
                  size="xs"
                  minRows={2}
                  placeholder="粘贴今天刚出的财报摘要、突发公告或研报核心数据，多空辩手将强制引用这里的一手信息交锋…"
                  value={holding.customNews ?? ''}
                  onChange={(e) => {
                    const txt = e.currentTarget.value
                    onChangeHolding({ ...holding, customNews: txt })
                  }}
                />
              )}
            </Stack>
          </Grid.Col>
        </Grid>

        {/* 0-Token 实时预检红线栏（自动适配空仓调研 vs 真实持仓诊断） */}
        <div className="precheck-strip">
          {isResearchMode ? (
            <div className="precheck-cell">
              <Text size="10px" c="dimmed" className="mono-num">RESEARCH MODE // 当前诉求</Text>
              <Text size="md" fw={800} className="mono-num" c="cyan.3">
                空仓调研 · {stock.market}
              </Text>
            </div>
          ) : (
            <div className={`precheck-cell ${holdingMetrics.unrealizedPnlPct < 0 ? 'danger' : 'good'}`}>
              <Text size="10px" c="dimmed" className="mono-num">UNREALIZED P&amp;L // 实时浮盈亏</Text>
              <Text size="md" fw={800} className="mono-num" c={holdingMetrics.unrealizedPnlPct >= 0 ? 'red.4' : 'teal.4'}>
                {holdingMetrics.unrealizedPnlPct >= 0 ? '+' : ''}{holdingMetrics.unrealizedPnlPct.toFixed(2)}%
              </Text>
            </div>
          )}

          <div className={`precheck-cell ${!isResearchMode && holdingMetrics.overAllocated ? 'danger' : ''}`}>
            <Group justify="space-between" gap={4} wrap="nowrap">
              <Text size="10px" c="dimmed" className="mono-num">
                {isResearchMode ? 'KELLY CAP // 首次建仓上限' : 'KELLY CAP // 凯利仓位上限'}
              </Text>
              {!isResearchMode && holdingMetrics.overAllocated && <ShieldAlert size={13} color="#ef4444" />}
            </Group>
            <Text size="md" fw={800} className="mono-num" c={!isResearchMode && holdingMetrics.overAllocated ? 'red.3' : 'gold.2'}>
              {isResearchMode ? `建议 ≤${indicators.kellyCapPct}%` : `${holding.positionPct}% / ≤${indicators.kellyCapPct}%`}
            </Text>
          </div>

          <div className={`precheck-cell ${!isResearchMode && holdingMetrics.stopBreached ? 'danger' : ''}`}>
            <Text size="10px" c="dimmed" className="mono-num">
              {isResearchMode ? 'KEY LEVELS // 20日支撑 / 压力' : 'HARD STOP // 个人硬止损价'}
            </Text>
            {isResearchMode ? (
              <Text size="md" fw={800} className="mono-num" c="gray.1">
                {indicators.supportLevel.toFixed(1)} / {indicators.resistanceLevel.toFixed(1)}
              </Text>
            ) : (
              <Text size="md" fw={800} className="mono-num" c={holdingMetrics.stopBreached ? 'red.3' : 'gray.1'}>
                {holdingMetrics.stopLossPrice.toFixed(2)}
                <Text span size="11px" c="dimmed" ml={6}>
                  ({holdingMetrics.stopBreached ? '已击穿!' : `安全垫 +${holdingMetrics.distanceToStopPct.toFixed(1)}%`})
                </Text>
              </Text>
            )}
          </div>

          <div className="precheck-cell">
            <Group justify="space-between" gap={4} wrap="nowrap">
              <Text size="10px" c="dimmed" className="mono-num">TEMPORAL T+5 // 同形态胜率</Text>
              <Sparkles size={12} color="#e6b85c" />
            </Group>
            <Text size="md" fw={800} className="mono-num" c="gold.3">
              {indicators.temporalAnalog.winRate5d}%
              <Text span size="11px" c="dimmed" ml={6}>
                (T+20 {indicators.temporalAnalog.medianRet20d >= 0 ? '+' : ''}{indicators.temporalAnalog.medianRet20d}%)
              </Text>
            </Text>
          </div>
        </div>
      </Stack>
    </Paper>
  )
}
