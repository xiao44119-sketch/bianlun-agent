import { useEffect, useMemo, useRef, useState } from 'react'
import { Badge, Button, Group, Paper, SegmentedControl, Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import {
  Copy,
  Download,
  Gavel,
  Image as ImageIcon,
  RotateCcw,
  ShieldAlert,
  Swords,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import type { HoldingPosition, Stock } from '../../types'
import type { HoldingMetrics, Rating, Step, StockIndicators } from '../../agent/types'
import { dataSourceLabel } from '../../data/stocks'
import { useAgentRun } from './useAgentRun'
import { RatingCard } from './RatingCard'
import { UsageBar } from './UsageBar'
import {
  isStreamAvailable,
  openTokenDanceUrl,
  setMockModeOverride,
  startOAuthLogin,
  subscribeStreamAvailable,
} from '../../lib/tokendance'
import { soundFx } from '../../lib/soundFx'
import {
  downloadTextFile,
  exportDecisionCardPng,
  exportFilename,
  runRecordToJson,
  runRecordToMarkdown,
} from '../../agent/export'
import { parseRiskStance } from '../../agent/guardrails'

function firstPendingIndex(steps: Step[]): number {
  for (let i = 0; i < steps.length; i += 1) {
    if (steps[i].status !== 'done') return i + 1
  }
  return steps.length
}

function errorMeta(kind: string): { title: string; hint: string } {
  switch (kind) {
    case 'unauth':
      return { title: '尚未连接 TokenPay 钱包', hint: '请点击下方一键发起官方 OAuth PKCE 授权（实时归因扣费），或先切离线演练预览流程。' }
    case 'reauth':
      return { title: 'TokenPay 授权需刷新 (reauthorize_api_key)', hint: '当前密钥已失效、过期或被禁用，重新完成 OAuth 授权即可继续。' }
    case 'quota':
      return { title: '周期额度已达上限 (api_key_quota)', hint: '当前密钥本周期限额已用完，请重新授权提高限额或等待周期重置。' }
    case 'recharge':
      return { title: 'Token 余额不足 (top_up_balance)', hint: '请在 TokenDance 完成充值，到账后一键从断点继续，绝不浪费已完成步骤。' }
    case 'rate_limit':
      return { title: '请求频率触发限流', hint: '稍等片刻后点击下方断点续跑。' }
    case 'network':
      return { title: '网络波动', hint: '请检查网络后从断点继续。' }
    case 'server':
      return { title: '上游模型服务繁忙', hint: '请稍后点下方「断点续跑」，已完成的步骤会自动复用不重复扣费。' }
    case 'parse':
      return {
        title: '本节点模型返回异常',
        hint: '系统已自动尝试非流式兜底；点击下方「断点续跑」只补跑当前失败节点（已完成席位不重跑），也可在右上角 TokenPay 中切换高速通道。',
      }
    default:
      return { title: '模型调用中断', hint: '支持精准断点续跑，只补跑失败节点，已完成的步骤不重复扣费。' }
  }
}

/** 根据当前辩论进度动态计算多空拔河指数（0 = 极空，50 = 均势，100 = 极多） */
function computeLiveBullScore(
  steps: Step[],
  rating: Rating | null,
  indicators?: StockIndicators,
  holdingMetrics?: HoldingMetrics,
): { bullPct: number; label: string } {
  if (rating) {
    const label =
      rating.bullScore >= 62
        ? '多头占优'
        : rating.bullScore <= 42
          ? '空头 / 风控压制'
          : '多空均势 · 严控仓位'
    return { bullPct: rating.bullScore, label }
  }

  let score = indicators ? Math.round(40 + indicators.temporalAnalog.winRate5d * 0.28) : 50
  if (holdingMetrics?.overAllocated) score -= 8
  if (holdingMetrics?.stopBreached) score -= 14

  const bullStep = steps.find((s) => s.id === 'committee:bull' || s.id === 'debate:bull')
  const bearStep = steps.find((s) => s.id === 'committee:bear' || s.id === 'debate:bear')
  const riskStep = steps.find((s) => s.id === 'committee:risk' || s.id === 'risk:conservative')

  if (bullStep?.status === 'done') score += 9
  if (bearStep?.status === 'done') score -= 9
  if (riskStep?.status === 'done') {
    const stance = parseRiskStance(riskStep.text)
    if (stance === '反对') score -= 16
    else if (stance === '支持') score += 8
  }

  const clamped = Math.max(15, Math.min(85, score))
  return {
    bullPct: clamped,
    label:
      steps.length === 0
        ? '等待敲槌开庭（已基于量化指标预估基准）'
        : clamped >= 58
          ? '辩论进行中 · 多头暂占上风'
          : clamped <= 44
            ? '辩论进行中 · 空头与风控施压'
            : '辩论进行中 · 多空激烈拉锯',
  }
}

export interface DebateBoardProps {
  stock: Stock
  holding?: HoldingPosition
  indicators?: StockIndicators
  holdingMetrics?: HoldingMetrics
  startToken?: number
}

export function DebateBoard({
  stock,
  holding,
  indicators,
  holdingMetrics,
  startToken = 0,
}: DebateBoardProps) {
  const [mode, setMode] = useState<'committee5' | 'legacy12'>('committee5')
  const [streamDegraded, setStreamDegraded] = useState(false)
  const { run, start, reset, continue: resume } = useAgentRun(stock, 2, undefined, holding, mode)
  const errorMetaInfo = run.error ? errorMeta(run.error.kind) : null
  const nextStep = run.error ? firstPendingIndex(run.steps) : 0
  const playedStepsRef = useRef<Set<string>>(new Set())
  const playedVerdictRef = useRef<string | null>(null)

  useEffect(() => subscribeStreamAvailable(() => setStreamDegraded(!isStreamAvailable())), [])

  // 按辩论庭审节点自动触发定制程序化声效（正方亮牌 / 反方亮牌 / 交锋清响 / 风控红章重击 / 主席落槌和弦）
  useEffect(() => {
    if (run.steps.length === 0) {
      playedStepsRef.current.clear()
      playedVerdictRef.current = null
      return
    }
    for (const s of run.steps) {
      if (s.status === 'done' && !playedStepsRef.current.has(s.id)) {
        playedStepsRef.current.add(s.id)
        if (s.id === 'committee:bull' || s.id === 'debate:bull') soundFx.playBullChime()
        else if (s.id === 'committee:bear' || s.id === 'debate:bear') soundFx.playBearChime()
        else if (s.id === 'committee:clash') soundFx.playClashSpark()
        else if (s.id === 'committee:risk' && parseRiskStance(s.text) === '反对') soundFx.playRiskVetoSlam()
      }
    }
  }, [run.steps])

  useEffect(() => {
    if (run.record && run.rating && playedVerdictRef.current !== run.record.id) {
      playedVerdictRef.current = run.record.id
      const hasVeto = run.rating.guardrails.some((g) => g.severity === 'veto')
      if (hasVeto) soundFx.playRiskVetoSlam()
      else soundFx.playVerdictChord()
    }
  }, [run.record, run.rating])

  useEffect(() => {
    if (startToken > 0) start(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startToken])

  const tug = useMemo(
    () => computeLiveBullScore(run.steps, run.rating, indicators, holdingMetrics),
    [run.steps, run.rating, indicators, holdingMetrics],
  )

  const bullStep = run.steps.find((s) => s.id === 'committee:bull')
  const bearStep = run.steps.find((s) => s.id === 'committee:bear')
  const clashStep = run.steps.find((s) => s.id === 'committee:clash')
  const riskStep = run.steps.find((s) => s.id === 'committee:risk')
  const legacyOtherSteps = run.steps.filter(
    (s) => !['committee:bull', 'committee:bear', 'committee:clash', 'committee:risk', 'manager'].includes(s.id),
  )

  const copyConclusion = async () => {
    if (!run.record) return
    try {
      await navigator.clipboard.writeText(runRecordToMarkdown(run.record))
      notifications.show({ color: 'gold', title: '已复制完整投委决策卡', message: 'Markdown 已写入剪贴板，可直接发给个人 Agent。' })
    } catch {
      notifications.show({ color: 'red', title: '复制失败', message: '请使用下方“导出 Markdown”下载。' })
    }
  }

  const exportRun = (format: 'md' | 'json') => {
    if (!run.record) return
    const filename = exportFilename(run.record, format)
    const text = format === 'md' ? runRecordToMarkdown(run.record) : runRecordToJson(run.record)
    downloadTextFile(
      filename,
      text,
      format === 'md' ? 'text/markdown;charset=utf-8' : 'application/json;charset=utf-8',
    )
    notifications.show({
      color: 'gold',
      title: `已导出 ${format.toUpperCase()} 交接包`,
      message: `${filename} 已开始下载。`,
    })
  }

  const exportPng = () => {
    if (!run.record) return
    exportDecisionCardPng(run.record)
    notifications.show({ color: 'gold', title: '决策卡 PNG 已生成', message: '1200×675 高清决策卡已开始下载。' })
  }

  return (
    <Paper className="ic-panel ic-panel-gold arena-panel-3d ic-reticle" p="lg" data-operation-state={run.state}>
      <Stack gap="md">
        {/* 顶栏控制 */}
        <Group justify="space-between" align="center" wrap="wrap" gap="sm">
          <div>
            <Group gap="xs">
              <Badge color="gold" variant="light" size="sm">STEP 02 · DEBATE ARENA</Badge>
              <Text fw={800} size="md">
                {holding?.name ?? stock.name} · 投委会对抗剧场
              </Text>
              {streamDegraded && <Badge color="yellow" variant="light" size="xs">非流式降级</Badge>}
            </Group>
            <Text size="xs" c="dimmed" mt={2}>
              正方（多头进攻）与反方（空头拆台）同屏对峙，首席风控官握有一票否决权
            </Text>
          </div>

          <Group gap="xs" wrap="wrap">
            <SegmentedControl
              size="xs"
              value={mode}
              onChange={(v) => setMode(v as 'committee5' | 'legacy12')}
              data={[
                { value: 'committee5', label: '5步精简' },
                { value: 'legacy12', label: '12步全员' },
              ]}
            />
            <Button
              size="xs"
              className="btn-gavel-orbit"
              fw={800}
              leftSection={<Gavel size={14} />}
              disabled={run.state === 'running'}
              onClick={() => {
                soundFx.playGavelStrike()
                start(true)
              }}
            >
              {run.state === 'running' ? '庭审交锋中…' : '敲槌开庭'}
            </Button>
            <Button size="xs" variant="subtle" color="gray" leftSection={<RotateCcw size={13} />} onClick={reset}>
              重置
            </Button>
          </Group>
        </Group>

        {/* 实时多空置信度拔河天平 */}
        <div className="tug-wrap">
          <Group justify="space-between" align="center" wrap="nowrap" gap="xs">
            <Group gap={5} wrap="nowrap">
              <TrendingUp size={14} color="#ef4444" />
              <Text size="xs" fw={800} c="red.4" className="mono-num">
                多头进攻 {tug.bullPct}%
              </Text>
            </Group>
            <Group gap={6} wrap="nowrap" style={{ minWidth: 0 }}>
              {run.state === 'running' && (
                <span className="sound-eq" aria-hidden="true">
                  <i /><i /><i /><i />
                </span>
              )}
              <Text size="11px" c="gold.2" fw={600} ta="center" truncate>
                {tug.label}
              </Text>
            </Group>
            <Group gap={5} wrap="nowrap">
              <Text size="xs" fw={800} c="teal.4" className="mono-num">
                空头 / 风控 {100 - tug.bullPct}%
              </Text>
              <TrendingDown size={14} color="#10b981" />
            </Group>
          </Group>
          <div className="tug-track" aria-label="多空实时拔河天平">
            <div className="tug-marker" style={{ left: `${tug.bullPct}%` }} />
          </div>
        </div>

        {/* 终审「盘前情景行动卡」+ Token 效率条 + 一键导出 */}
        {run.rating && (
          <Stack gap="xs">
            <RatingCard rating={run.rating} dataLabel={dataSourceLabel(stock)} />
            <UsageBar
              totalCalls={run.totalCalls}
              promptTokens={run.promptTokens}
              completionTokens={run.completionTokens}
              durationMs={run.durationMs}
            />
            <Group gap="xs" wrap="wrap">
              <Button size="xs" color="gold" variant="light" leftSection={<ImageIcon size={14} />} onClick={exportPng}>
                保存决策卡 PNG
              </Button>
              <Button size="xs" variant="outline" color="gray" leftSection={<Copy size={14} />} onClick={copyConclusion}>
                复制给个人 Agent
              </Button>
              <Button size="xs" variant="subtle" color="gray" leftSection={<Download size={14} />} onClick={() => exportRun('md')}>
                导出 Markdown
              </Button>
              <Button size="xs" variant="subtle" color="gray" leftSection={<Download size={14} />} onClick={() => exportRun('json')}>
                导出 JSON
              </Button>
            </Group>
          </Stack>
        )}

        {/* 错误与 TokenDance-Recovery-Action 三分支自愈 + 精准断点续跑 */}
        {run.state === 'error' && errorMetaInfo && (
          <Paper p="md" style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.4)', borderRadius: 8 }}>
            <Text size="sm" fw={700} c="red.3">{errorMetaInfo.title}</Text>
            <Text size="xs" c="gray.3" mt={4}>{errorMetaInfo.hint}</Text>
            <Text size="xs" c="dimmed" mt={4} className="mono-num">{run.error?.message}</Text>
            <Group gap="xs" mt="sm" wrap="wrap">
              {(run.error?.kind === 'unauth' || run.error?.kind === 'reauth' || run.error?.kind === 'quota') && (
                <Button size="xs" color="gold" c="dark.9" fw={800} onClick={() => void startOAuthLogin()}>
                  一键连接 TokenPay 钱包 (PKCE)
                </Button>
              )}
              {run.error?.kind === 'recharge' && (
                <Button size="xs" color="gold" c="dark.9" fw={800} onClick={() => openTokenDanceUrl('https://tokendance.space/billing')}>
                  前往 TokenDance 充值 ↗
                </Button>
              )}
              <Button size="xs" variant="light" color="teal" onClick={() => resume(false)}>
                从第 {nextStep} 步断点续跑
              </Button>
              {run.error?.kind === 'unauth' && (
                <Button
                  size="xs"
                  variant="subtle"
                  color="gray"
                  onClick={() => {
                    setMockModeOverride(true)
                    start(true)
                  }}
                >
                  切离线演练先体验
                </Button>
              )}
            </Group>
          </Paper>
        )}

        {/* 空态引导 */}
        {run.steps.length === 0 && (
          <Paper p="lg" style={{ background: 'rgba(5,8,16,0.58)', border: '1px dashed rgba(230,184,92,0.28)', borderRadius: 8 }}>
            <Stack align="center" gap={6}>
              <Swords size={26} color="#e6b85c" />
              <Text size="sm" fw={700} c="gold.2">
                投委会席位已就绪 · 点击「敲槌开庭」启动 5 步异构交锋
              </Text>
              <Text size="xs" c="dimmed" ta="center" maw={480}>
                1-2. 多头进攻手 &amp; 空头拆台手并行质证 → 3. 交叉质询直撞核心分歧 → 4. 首席风控官按你的真实仓位审止损 → 5. 主席落槌生成盘前情景行动卡。
              </Text>
            </Stack>
          </Paper>
        )}

        {/* V2.0 高密度 5 步辩论席：3D 正反左右对垒 + 浮空 VS 徽章 + 交叉质询 + 首席风控 */}
        {(bullStep || bearStep) && (
          <div className="arena-split">
            {bullStep && bearStep && (
              <div className="arena-vs-orb" aria-hidden="true">VS</div>
            )}
            {bullStep && (
              <div className={`podium-card podium-bull ${bullStep.status === 'running' ? 'is-streaming' : ''}`}>
                <div className="podium-head">
                  <div className="podium-speaker">
                    <span className="podium-avatar podium-avatar-bull" aria-hidden="true">🔥</span>
                    <div style={{ minWidth: 0 }}>
                      <Group gap={6} wrap="nowrap">
                        <Badge color="red" variant="light" size="xs">正方一辩 · 多头进攻手</Badge>
                      </Group>
                      <Text size="11px" c="dimmed" mt={2} truncate>
                        买方进攻派 · 盯盈利催化与胜率赔率
                      </Text>
                    </div>
                  </div>
                  <StepStatusTag step={bullStep} />
                </div>
                <Text className="podium-body">
                  {bullStep.text || (bullStep.status === 'running' ? '🔥 正在调取支撑位与 T+5 胜率组织攻势…' : '待命…')}
                  {bullStep.status === 'running' && <span className="debate-cursor">▍</span>}
                </Text>
              </div>
            )}

            {bearStep && (
              <div className={`podium-card podium-bear ${bearStep.status === 'running' ? 'is-streaming' : ''}`}>
                <div className="podium-head">
                  <div className="podium-speaker">
                    <span className="podium-avatar podium-avatar-bear" aria-hidden="true">🧊</span>
                    <div style={{ minWidth: 0 }}>
                      <Group gap={6} wrap="nowrap">
                        <Badge color="teal" variant="light" size="xs">反方一辩 · 空头拆台手</Badge>
                      </Group>
                      <Text size="11px" c="dimmed" mt={2} truncate>
                        毒舌质疑派 · 专戳高估值与回撤暗雷
                      </Text>
                    </div>
                  </div>
                  <StepStatusTag step={bearStep} />
                </div>
                <Text className="podium-body">
                  {bearStep.text || (bearStep.status === 'running' ? '🧊 正在核查波动率、最大回撤与估值陷阱…' : '待命…')}
                  {bearStep.status === 'running' && <span className="debate-cursor">▍</span>}
                </Text>
              </div>
            )}
          </div>
        )}

        {clashStep && (
          <div className={`podium-card podium-clash ${clashStep.status === 'running' ? 'is-streaming' : ''}`}>
            <div className="podium-head">
              <div className="podium-speaker">
                <span className="podium-avatar podium-avatar-clash" aria-hidden="true">⚡</span>
                <div style={{ minWidth: 0 }}>
                  <Group gap={6} wrap="nowrap">
                    <Swords size={13} color="#e6b85c" />
                    <Badge color="gold" variant="light" size="xs">自由辩论 · 核心分歧直撞</Badge>
                  </Group>
                  <Text size="11px" c="dimmed" mt={2} truncate>
                    交叉质询裁判 · 提炼唯一死结、拒绝和稀泥
                  </Text>
                </div>
              </div>
              <StepStatusTag step={clashStep} />
            </div>
            <Text className="podium-body">
              {clashStep.text || (clashStep.status === 'running' ? '⚡ 正在提炼双方最不可调和的单一核心分歧…' : '等待多空亮底牌后交叉质询…')}
              {clashStep.status === 'running' && <span className="debate-cursor">▍</span>}
            </Text>
          </div>
        )}

        {riskStep && (() => {
          const riskStance = riskStep.status === 'done' ? parseRiskStance(riskStep.text) : null
          const isVeto = riskStance === '反对'
          return (
            <div className={`podium-card podium-risk ${isVeto ? 'is-veto' : ''} ${riskStep.status === 'running' ? 'is-streaming' : ''}`}>
              <div className="podium-head">
                <div className="podium-speaker">
                  <span
                    className={`podium-avatar ${isVeto ? 'podium-avatar-veto' : 'podium-avatar-risk'}`}
                    aria-hidden="true"
                  >
                    {isVeto ? '🚨' : '🛡️'}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <Group gap={6} wrap="wrap">
                      <ShieldAlert size={13} color={isVeto ? '#f87171' : '#38bdf8'} />
                      <Badge color={isVeto ? 'red' : 'cyan'} variant="light" size="xs">首席风控官 · 一票否决席</Badge>
                      {riskStance && (
                        <Badge
                          color={riskStance === '反对' ? 'red' : riskStance === '支持' ? 'teal' : 'gray'}
                          variant="filled"
                          size="xs"
                        >
                          立场：{riskStance}
                        </Badge>
                      )}
                    </Group>
                    <Text size="11px" c="dimmed" mt={2} truncate>
                      铁面红线席 · 严审凯利仓位上限与硬止损线
                    </Text>
                  </div>
                </div>
                <StepStatusTag step={riskStep} />
              </div>
              <Text className="podium-body">
                {riskStep.text || (riskStep.status === 'running' ? '🛡️ 正在校验真实仓位与凯利安全上限…' : '等待交叉质询完毕后介入审理…')}
                {riskStep.status === 'running' && <span className="debate-cursor">▍</span>}
              </Text>
            </div>
          )
        })()}

        {/* 兼容传统 12 步全员模式渲染 */}
        {legacyOtherSteps.length > 0 && (
          <Stack gap="xs">
            {legacyOtherSteps.map((s) => (
              <div key={s.id} className="podium-card">
                <Group justify="space-between" mb={4}>
                  <Badge color="gray" variant="light" size="xs">{s.role}</Badge>
                  <StepStatusTag step={s} />
                </Group>
                <Text size="xs" c="gray.3">
                  {s.text || '等待中…'}
                  {s.status === 'running' && <span className="debate-cursor">▍</span>}
                </Text>
              </div>
            ))}
          </Stack>
        )}
      </Stack>
    </Paper>
  )
}

function StepStatusTag({ step }: { step: Step }) {
  if (step.status === 'running') return <Text size="10px" c="gold.3" className="mono-num">STREAMING…</Text>
  if (step.status === 'done') {
    return (
      <Text size="10px" c="dimmed" className="mono-num">
        {step.durationMs ? `${(step.durationMs / 1000).toFixed(1)}s` : 'DONE'}
      </Text>
    )
  }
  if (step.status === 'failed') return <Text size="10px" c="red.4" className="mono-num">FAILED</Text>
  return <Text size="10px" c="dimmed" className="mono-num">PENDING</Text>
}
