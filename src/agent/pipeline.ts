import type { ChatMessage, HoldingPosition, Stock } from '../types'
import { chatStream, isMockMode, isRechargeFailure, TokenDanceError } from '../lib/tokendance'
import type { ChatUsage } from '../lib/tokendance'
import { makeMockChat } from '../lib/mockChat'
import { buildMarketBrief } from './context'
import { dataSourceLabel } from '../data/stocks'
import { computeHoldingMetrics, computeIndicators } from './indicators'
import {
  buildManagerMessages,
  maxTokensFor,
  roles,
  systemPrompt,
  type Role,
  type UpstreamMessage,
} from './roles'
import { applyGuardrails, fallbackRating, parseManagerJson, parseRiskStance } from './guardrails'
import type {
  ChatFn,
  ChatOptions,
  PipelineEvent,
  Rating,
  RunRecord,
  Step,
  StepId,
  StepPhase,
  TopicContext,
} from './types'

export interface StepDef {
  id: StepId
  role: string
  phase: StepPhase
  parallel: boolean
}

/**
 * V2.0 默认高密度 5 步异构投委会（压缩重复上下文、每次任务 5 步裁决）：
 *   1-2. 多头进攻手 || 空头拆台手（并行直出带数字证据论点）
 *   3.   核心分歧质询（1 轮直撞，不水回合）
 *   4.   首席风控官（结合用户真实仓位 + 止损红线）
 *   5.   投委会主席终审（严格 JSON：盘前情景行动卡 + T+5/T+20 三情景推演）
 */
export const COMMITTEE_STEP_DEFS: StepDef[] = [
  { id: 'committee:bull', role: '多头进攻手', phase: 'debate', parallel: true },
  { id: 'committee:bear', role: '空头拆台手', phase: 'debate', parallel: true },
  { id: 'committee:clash', role: '核心分歧质询', phase: 'debate', parallel: false },
  { id: 'committee:risk', role: '首席风控官', phase: 'risk', parallel: false },
  { id: 'manager', role: '投委会主席', phase: 'manager', parallel: false },
]

/** 兼容专题辩论与传统 12 步深度流水线 */
export const LEGACY_STEP_DEFS: StepDef[] = [
  { id: 'analyst:fundamental', role: '基本面分析师', phase: 'analyst', parallel: true },
  { id: 'analyst:sentiment', role: '情绪分析师', phase: 'analyst', parallel: true },
  { id: 'analyst:news', role: '新闻分析师', phase: 'analyst', parallel: true },
  { id: 'analyst:technical', role: '技术分析师', phase: 'analyst', parallel: true },
  { id: 'debate:bull', role: '看多研究员', phase: 'debate', parallel: false },
  { id: 'debate:bear', role: '看空研究员', phase: 'debate', parallel: false },
  { id: 'debate:bull:r2', role: '看多研究员', phase: 'debate', parallel: false },
  { id: 'debate:bear:r2', role: '看空研究员', phase: 'debate', parallel: false },
  { id: 'risk:aggressive', role: '激进风控', phase: 'risk', parallel: true },
  { id: 'risk:conservative', role: '保守风控', phase: 'risk', parallel: true },
  { id: 'risk:neutral', role: '中性风控', phase: 'risk', parallel: true },
  { id: 'manager', role: '基金经理', phase: 'manager', parallel: false },
]

/** 复现实验精简 5 步流水线 */
export const REPRO_STEP_DEFS: StepDef[] = COMMITTEE_STEP_DEFS

const ROLE_BY_ID = new Map<StepId, Role>(roles.map((r) => [r.id, r]))

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function isCancelled(error: unknown): boolean {
  if (error instanceof TokenDanceError) return error.kind === 'cancelled'
  if (error instanceof DOMException) return error.name === 'AbortError'
  return (error as { code?: string })?.code === 'cancelled'
}

export function createInitialSteps(defs: StepDef[] = COMMITTEE_STEP_DEFS): Step[] {
  return defs.map((d) => ({
    id: d.id,
    role: d.role,
    phase: d.phase,
    status: 'pending' as const,
    text: '',
    attempt: 0,
  }))
}

function collectUpstream(step: Step, stepsById: Map<StepId, Step>, defs: StepDef[]): UpstreamMessage[] {
  const role = step.id === 'manager' ? undefined : ROLE_BY_ID.get(step.id)
  const reads = role?.reads ?? defs.map((d) => d.id).filter((id) => id !== 'manager')
  return reads
    .map((id) => stepsById.get(id))
    .filter((s): s is Step => Boolean(s && s.status === 'done' && s.text))
    .map((s) => ({ id: s.id, role: s.role, text: s.text }))
}

function buildRoleMessages(
  step: Step,
  stock: Stock,
  brief: string,
  upstream: UpstreamMessage[],
  holding?: HoldingPosition,
  topic?: TopicContext,
): ChatMessage[] {
  if (step.id === 'manager') return buildManagerMessages(stock, brief, upstream, topic)
  if (topic) {
    const role = ROLE_BY_ID.get(step.id)!
    const stance = topic.prompts[step.id] ?? `你是${role.role}。结合议题给出判断，一两句，直接输出观点。`
    const upstreamBlock = role.reads.length
      ? `\n\n以下是你前面角色的发言，必须引用并回应：\n${upstream.map((u) => `【${u.role}】${u.text}`).join('\n')}`
      : ''
    return [systemPrompt, { role: 'user', content: `${brief}${upstreamBlock}\n\n${stance}` }]
  }
  const role = ROLE_BY_ID.get(step.id)!
  return [systemPrompt, { role: 'user', content: role.buildPrompt(stock, brief, upstream, holding) }]
}

interface RunState {
  steps: Step[]
  stepsById: Map<StepId, Step>
  totalCalls: number
  promptTokens: number
  completionTokens: number
  topicTitle?: string
  mode: RunRecord['mode']
}

function applyUsage(state: RunState, usage: ChatUsage | null): void {
  if (!usage) return
  state.promptTokens += usage.promptTokens ?? 0
  state.completionTokens += usage.completionTokens ?? 0
}

async function runStep(
  step: Step,
  stock: Stock,
  brief: string,
  state: RunState,
  defs: StepDef[],
  opts: { signal?: AbortSignal; onEvent: (e: PipelineEvent) => void; chat: ChatFn },
  holding?: HoldingPosition,
  topic?: TopicContext,
): Promise<Step> {
  step.status = 'running'
  step.startedAt = Date.now()
  opts.onEvent({ type: 'step-start', step })

  let lastError: unknown
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    step.attempt = attempt
    let acc = ''
    try {
      const upstream = collectUpstream(step, state.stepsById, defs)
      const messages = buildRoleMessages(step, stock, brief, upstream, holding, topic)
      const result = await opts.chat(messages, {
        signal: opts.signal,
        maxTokens: maxTokensFor(step.id),
        onDelta: (delta) => {
          acc += delta
          opts.onEvent({ type: 'step-delta', id: step.id, text: acc })
        },
      })
      step.text = result.text
      applyUsage(state, result.usage)
      state.totalCalls += 1
      step.status = 'done'
      step.durationMs = Date.now() - (step.startedAt ?? Date.now())
      step.promptTokens = result.usage?.promptTokens
      step.completionTokens = result.usage?.completionTokens
      opts.onEvent({ type: 'step-done', step })
      return step
    } catch (error) {
      lastError = error
      if (isCancelled(error)) throw error
      if (isRechargeFailure(error)) throw error
      if (attempt < 2) {
        await sleep(600)
        continue
      }
    }
  }

  step.status = 'failed'
  step.text = ''
  opts.onEvent({ type: 'step-error', id: step.id, error: lastError as Error })
  throw lastError
}

export type ResumeState = Pick<RunRecord, 'steps' | 'totalCalls' | 'promptTokens' | 'completionTokens'>

export interface RunPipelineOptions {
  signal?: AbortSignal
  resume?: ResumeState
  mode?: 'committee5' | 'legacy12'
  rounds?: number
  defs?: StepDef[]
  holding?: HoldingPosition
  onEvent: (e: PipelineEvent) => void
  chat?: ChatFn
  topic?: TopicContext
}

export async function runPipeline(
  stock: Stock,
  opts: RunPipelineOptions,
): Promise<RunRecord> {
  const chat =
    opts.chat ??
    (isMockMode()
      ? makeMockChat(stock, opts.holding)
      : async (messages: ChatMessage[], c: ChatOptions = {}) => {
          const r = await chatStream(messages, {
            signal: c.signal,
            onDelta: c.onDelta,
            maxTokens: c.maxTokens,
          })
          return { text: r.text, usage: r.usage }
        })

  const runOpts = { signal: opts.signal, onEvent: opts.onEvent, chat }
  const startedAt = Date.now()
  const mode: RunRecord['mode'] = opts.topic ? 'topic' : opts.mode ?? 'committee5'

  const baseDefs = opts.defs ?? (mode === 'committee5' ? COMMITTEE_STEP_DEFS : LEGACY_STEP_DEFS)
  const rounds = opts.rounds ?? 2
  const defs = baseDefs.filter((d) => !(rounds === 1 && d.id.endsWith(':r2')))

  const steps = (opts.resume?.steps ?? createInitialSteps(defs)).map((s) => ({ ...s }))
  const state: RunState = {
    steps,
    stepsById: new Map(steps.map((s) => [s.id, s])),
    totalCalls: opts.resume?.totalCalls ?? 0,
    promptTokens: opts.resume?.promptTokens ?? 0,
    completionTokens: opts.resume?.completionTokens ?? 0,
    topicTitle: opts.topic?.title,
    mode,
  }
  const brief = opts.topic?.brief ?? buildMarketBrief(stock, opts.holding)

  // 按阶段依次执行；同一阶段内连续 parallel=true 的步骤并发跑，其余串行跑
  for (const phase of ['analyst', 'debate', 'risk', 'manager'] as StepPhase[]) {
    if (opts.signal?.aborted) throw new TokenDanceError('已取消', { code: 'cancelled', kind: 'cancelled' })
    const group = defs.filter((d) => d.phase === phase)
    const parallelBatch = group
      .filter((d) => d.parallel)
      .map((d) => state.stepsById.get(d.id)!)
      .filter((s) => s && s.status !== 'done')
    if (parallelBatch.length > 0) {
      await Promise.all(
        parallelBatch.map((s) => runStep(s, stock, brief, state, defs, runOpts, opts.holding, opts.topic)),
      )
    }
    const serialSteps = group
      .filter((d) => !d.parallel)
      .map((d) => state.stepsById.get(d.id)!)
      .filter((s) => s && s.status !== 'done')
    for (const step of serialSteps) {
      if (opts.signal?.aborted) throw new TokenDanceError('已取消', { code: 'cancelled', kind: 'cancelled' })
      await runStep(step, stock, brief, state, defs, runOpts, opts.holding, opts.topic)
    }
  }

  const managerStep = state.stepsById.get('manager')!
  let model = parseManagerJson(managerStep.text)

  if (!model) {
    try {
      const upstream = collectUpstream(managerStep, state.stepsById, defs)
      const retry = await runOpts.chat(
        [
          systemPrompt,
          {
            role: 'user',
            content:
              `以下是${stock.name}投委会辩论观点，请综合后只输出一个合法 JSON 对象，不要任何额外文字：\n` +
              upstream.map((u) => `【${u.role}】${u.text}`).join('\n') +
              '\n{"rating":"买入|增持|持有|减持|卖出","confidence":0-100,"bullScore":0-100,"summary":"一句话","risks":["风险1"],"invalidation":"失效条件"}',
          },
        ],
        { signal: opts.signal, maxTokens: 360 },
      )
      managerStep.text = retry.text
      applyUsage(state, retry.usage)
      state.totalCalls += 1
      model = parseManagerJson(retry.text)
    } catch (error) {
      if (isCancelled(error) || isRechargeFailure(error)) throw error
    }
  }

  if (!model) {
    const rating: Rating = applyTopicGuardrail(fallbackRating(stock, opts.holding), opts.topic)
    opts.onEvent({ type: 'guardrail', rating })
    const record = finalize(stock, state, rating, startedAt, opts.holding)
    opts.onEvent({ type: 'done', record })
    return record
  }

  const riskStances = defs
    .filter((d) => d.phase === 'risk')
    .map((d) => state.stepsById.get(d.id)!)
    .filter(Boolean)
    .map((s) => parseRiskStance(s.text))

  const rating = applyTopicGuardrail(
    applyGuardrails({ stock, riskStances, model, holding: opts.holding }),
    opts.topic,
  )
  opts.onEvent({ type: 'guardrail', rating })
  const record = finalize(stock, state, rating, startedAt, opts.holding)
  opts.onEvent({ type: 'done', record })
  return record
}

function applyTopicGuardrail(rating: Rating, topic?: TopicContext): Rating {
  if (!topic) return rating
  rating.guardrails.push({
    id: 'topic-only',
    severity: 'info',
    reason: topic.closingNote ?? '议题类辩论：评级仅适用于议题立场，不构成个股买卖指令',
  })
  return rating
}

function finalize(
  stock: Stock,
  state: RunState,
  rating: Rating,
  startedAt: number,
  holding?: HoldingPosition,
): RunRecord {
  const indicators = computeIndicators(stock.series)
  const holdingMetrics = holding ? computeHoldingMetrics(holding, indicators) : undefined
  return {
    id: `ic-${Date.now()}`,
    stockId: stock.code,
    stockName: stock.name,
    mode: state.mode,
    topic: state.topicTitle,
    holding,
    holdingMetrics,
    indicators,
    rating,
    steps: state.steps,
    totalCalls: state.totalCalls,
    promptTokens: state.promptTokens,
    completionTokens: state.completionTokens,
    durationMs: Date.now() - startedAt,
    startedAt,
    dataLabel: dataSourceLabel(stock),
  }
}
