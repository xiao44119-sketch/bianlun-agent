import { Badge, Group, Stack, Text, Tooltip } from '@mantine/core'
import { AlertTriangle, ShieldAlert } from 'lucide-react'
import type { Rating, RatingLevel } from '../../agent/types'

const LEVEL_ORDER: RatingLevel[] = ['卖出', '减持', '持有', '增持', '买入']
const LEVEL_INDEX: Record<RatingLevel, number> = {
  买入: 4,
  增持: 3,
  持有: 2,
  减持: 1,
  卖出: 0,
}

export interface RatingCardProps {
  rating: Rating
  dataLabel?: string
}

export function RatingCard({ rating, dataLabel }: RatingCardProps) {
  const isFallback = rating.source === 'rule-fallback'
  const vetoHits = rating.guardrails.filter((g) => g.severity === 'veto')
  const levelColor =
    rating.level === '买入' || rating.level === '增持'
      ? 'red.4'
      : rating.level === '减持' || rating.level === '卖出'
        ? 'teal.4'
        : 'gold.2'

  return (
    <div className={`action-card ic-reticle ${vetoHits.length > 0 ? 'has-veto' : ''}`}>
      <Stack gap="sm">
        <Group justify="space-between" align="flex-start" wrap="wrap" gap="sm">
          <div>
            <Group gap="xs" mb={4}>
              <Text size="10px" c="gold.3" fw={700} className="mono-num">
                ⚖️ TOMORROW OPENING ACTION CARD // 投委会主席终审
              </Text>
              <Badge color={isFallback ? 'orange' : 'gold'} variant="light" size="xs">
                {isFallback ? '规则兜底，非模型输出' : '模型终审 + 硬规则护栏'}
              </Badge>
            </Group>
            <Group gap="sm" align="baseline" wrap="wrap">
              <Text fw={900} className="verdict-title-3d" c={levelColor}>
                {rating.level}
              </Text>
              <Text size="sm" c="gray.3" className="mono-num">
                置信度 <strong>{rating.confidence}%</strong> · 多空指数 <strong>{rating.bullScore}/100</strong>
              </Text>
            </Group>
          </div>

          {vetoHits.length > 0 && (
            <div className="veto-stamp" role="status">
              <ShieldAlert size={14} />
              <span>RISK VETO · 风控强刹</span>
            </div>
          )}
        </Group>

        {/* 五档评级刻度 */}
        <div className="rating-scale" aria-label="评级刻度">
          <span
            className="rating-scale-pointer"
            style={{ left: `${(LEVEL_INDEX[rating.level] / (LEVEL_ORDER.length - 1)) * 100}%` }}
            aria-hidden="true"
          />
          {LEVEL_ORDER.map((lv) => (
            <span
              key={lv}
              className="rating-scale-seg"
              data-active={LEVEL_INDEX[rating.level] === LEVEL_INDEX[lv] || undefined}
            >
              {lv}
            </span>
          ))}
        </div>

        {/* 盘前一句话定调 */}
        {rating.summary && (
          <Text size="sm" fw={600} c="gray.1" style={{ lineHeight: 1.6 }}>
            {rating.summary}
          </Text>
        )}

        {/* 盘前情景 4 格参数 */}
        {rating.actionPlan && (
          <Stack gap={8}>
            <div className="action-headline-3d">
              <Text size="xs" fw={800} c="gold.1" style={{ letterSpacing: '0.01em' }}>
                盘前核心动作：{rating.actionPlan.headline}
              </Text>
            </div>
            <div className="action-grid">
              <div className="action-box">
                <Text size="10px" c="dimmed" className="mono-num">📍 合理关注区间</Text>
                <Text size="xs" fw={700} className="mono-num" c="gray.1" mt={4}>
                  {rating.actionPlan.entryZone}
                </Text>
              </div>
              <div className="action-box" style={{ borderColor: 'rgba(239,68,68,0.4)' }}>
                <Text size="10px" c="red.3" className="mono-num">🛑 硬止损价位</Text>
                <Text size="xs" fw={800} className="mono-num" c="red.3" mt={4}>
                  {rating.actionPlan.stopLossPrice}
                </Text>
              </div>
              <div className="action-box" style={{ borderColor: 'rgba(16,185,129,0.4)' }}>
                <Text size="10px" c="teal.3" className="mono-num">💰 分批止盈目标</Text>
                <Text size="xs" fw={700} className="mono-num" c="teal.3" mt={4}>
                  {rating.actionPlan.takeProfitPrice}
                </Text>
              </div>
              <div className="action-box" style={{ borderColor: 'rgba(230,184,92,0.42)' }}>
                <Text size="10px" c="gold.3" className="mono-num">⚖️ 单票仓位上限</Text>
                <Text size="xs" fw={800} className="mono-num" c="gold.2" mt={4}>
                  ≤ {rating.actionPlan.maxPositionPct}%
                </Text>
              </div>
            </div>
          </Stack>
        )}

        {/* T+5 / T+20 三情景 3D 时序推演矩阵 */}
        {rating.scenarios && (
          <Stack gap={6}>
            <Text size="10px" c="dimmed" className="mono-num">
              🧭 SCENARIO MATRIX // {rating.scenarios.horizon}
            </Text>
            <div className="scenario-grid">
              <div className="scenario-cell" style={{ borderTop: '2.5px solid #ef4444' }}>
                <Group justify="space-between">
                  <Text size="xs" fw={700} c="red.4">🚀 乐观突破</Text>
                  <Text size="xs" fw={800} className="mono-num" c="red.3">{rating.scenarios.bull.prob}%</Text>
                </Group>
                <Text size="sm" fw={800} className="mono-num" mt={3}>{rating.scenarios.bull.targetPrice}</Text>
                <Text size="11px" c="dimmed" mt={3} style={{ lineHeight: 1.5 }}>{rating.scenarios.bull.trigger}</Text>
                <div className="scenario-prob-rail">
                  <div className="scenario-prob-fill" style={{ width: `${Math.min(100, rating.scenarios.bull.prob)}%`, background: 'linear-gradient(90deg, #ef4444, #fb7185)' }} />
                </div>
              </div>
              <div className="scenario-cell" style={{ borderTop: '2.5px solid #e6b85c' }}>
                <Group justify="space-between">
                  <Text size="xs" fw={700} c="gold.3">🧭 基准震荡</Text>
                  <Text size="xs" fw={800} className="mono-num" c="gold.2">{rating.scenarios.base.prob}%</Text>
                </Group>
                <Text size="sm" fw={800} className="mono-num" mt={3}>{rating.scenarios.base.targetPrice}</Text>
                <Text size="11px" c="dimmed" mt={3} style={{ lineHeight: 1.5 }}>{rating.scenarios.base.trigger}</Text>
                <div className="scenario-prob-rail">
                  <div className="scenario-prob-fill" style={{ width: `${Math.min(100, rating.scenarios.base.prob)}%`, background: 'linear-gradient(90deg, #c9922c, #fce2a6)' }} />
                </div>
              </div>
              <div className="scenario-cell" style={{ borderTop: '2.5px solid #10b981' }}>
                <Group justify="space-between">
                  <Text size="xs" fw={700} c="teal.4">🛡️ 破位风控</Text>
                  <Text size="xs" fw={800} className="mono-num" c="teal.3">{rating.scenarios.bear.prob}%</Text>
                </Group>
                <Text size="sm" fw={800} className="mono-num" mt={3}>{rating.scenarios.bear.targetPrice}</Text>
                <Text size="11px" c="dimmed" mt={3} style={{ lineHeight: 1.5 }}>{rating.scenarios.bear.trigger}</Text>
                <div className="scenario-prob-rail">
                  <div className="scenario-prob-fill" style={{ width: `${Math.min(100, rating.scenarios.bear.prob)}%`, background: 'linear-gradient(90deg, #059669, #34d399)' }} />
                </div>
              </div>
            </div>
          </Stack>
        )}

        {/* 风险与失效条件 */}
        {rating.risks.length > 0 && (
          <Stack gap={3}>
            {rating.risks.map((r, i) => (
              <Text key={i} size="xs" c="gray.3">
                • {r}
              </Text>
            ))}
          </Stack>
        )}

        {rating.invalidation && (
          <Group gap={6} align="flex-start" wrap="nowrap">
            <AlertTriangle size={14} color="#e6b85c" style={{ flexShrink: 0, marginTop: 2 }} />
            <Text size="xs" c="gold.2">
              <strong>失效条件：</strong>
              {rating.invalidation}
            </Text>
          </Group>
        )}

        {/* 硬风控护栏命中标签 */}
        {rating.guardrails.length > 0 && (
          <Group gap={6} wrap="wrap">
            {rating.guardrails.map((g, i) => (
              <Tooltip key={i} label={g.reason} position="top" multiline w={280}>
                <span style={{ display: 'inline-block' }}>
                  <Badge
                    color={g.severity === 'veto' ? 'red' : g.severity === 'warn' ? 'yellow' : 'gray'}
                    variant="light"
                    size="sm"
                  >
                    护栏 · {g.id}
                  </Badge>
                </span>
              </Tooltip>
            ))}
          </Group>
        )}

        {dataLabel && (
          <Text size="10px" c="dimmed" mt="xs" className="mono-num">
            数据口径：{dataLabel} · 规则兜底已标注，不构成投资建议
          </Text>
        )}
      </Stack>
    </div>
  )
}
