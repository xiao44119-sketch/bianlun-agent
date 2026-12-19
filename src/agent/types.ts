import type { ChatMessage, HoldingPosition } from '../types'
import type { ChatUsage } from '../lib/tokendance'

export type StepId =
  | 'committee:bull'
  | 'committee:bear'
  | 'committee:clash'
  | 'committee:risk'
  | 'analyst:fundamental'
  | 'analyst:sentiment'
  | 'analyst:news'
  | 'analyst:technical'
  | 'debate:bull'
  | 'debate:bear'
  | 'debate:bull:r2'
  | 'debate:bear:r2'
  | 'risk:aggressive'
  | 'risk:conservative'
  | 'risk:neutral'
  | 'manager'

export type StepPhase = 'analyst' | 'debate' | 'risk' | 'manager'
export type StepStatus = 'pending' | 'running' | 'done' | 'failed'

export interface Step {
  id: StepId
  role: string
  phase: StepPhase
  status: StepStatus
  text: string
  startedAt?: number
  durationMs?: number
  promptTokens?: number
  completionTokens?: number
  attempt: number
}

export type RatingLevel = '买入' | '增持' | '持有' | '减持' | '卖出'

export type GuardrailId =
  | 'risk-veto'
  | 'position-cap'
  | 'stop-loss-breach'
  | 'high-vol-cap'
  | 'low-conf-downgrade'
  | 'clamp'
  | 'system-note'
  | 'topic-only'

export interface GuardrailHit {
  id: GuardrailId
  reason: string
  severity?: 'veto' | 'warn' | 'info'
}

export interface ActionPlan {
  headline: string
  entryZone: string
  stopLossPrice: string
  takeProfitPrice: string
  maxPositionPct: number
}

export interface ScenarioBranch {
  prob: number
  targetPrice: string
  trigger: string
}

export interface ScenarioMatrix {
  horizon: string
  bull: ScenarioBranch
  base: ScenarioBranch
  bear: ScenarioBranch
}

export interface Rating {
  level: RatingLevel
  confidence: number
  /** 多头优势分 0-100（>50 偏多，<50 偏空，用于多空拔河条） */
  bullScore: number
  summary: string
  risks: string[]
  invalidation?: string
  actionPlan?: ActionPlan
  scenarios?: ScenarioMatrix
  source: 'model' | 'rule-fallback'
  guardrails: GuardrailHit[]
}

export interface TemporalAnalog {
  regimeLabel: string
  sampleCount: number
  winRate5d: number
  medianRet5d: number
  winRate20d: number
  medianRet20d: number
  worstDd20d: number
}

export interface StockIndicators {
  ma5: number
  ma20: number
  momentum20: number
  volatility: number
  maxDrawdown: number
  rsi14: number
  supportLevel: number
  resistanceLevel: number
  kellyCapPct: number
  temporalAnalog: TemporalAnalog
}

export interface HoldingMetrics {
  unrealizedPnlPct: number
  distanceToStopPct: number
  stopLossPrice: number
  overAllocated: boolean
  stopBreached: boolean
}

/** 专题辩论模式：为流水线注入一套议题脚本，替代个股行情 brief。 */
export interface TopicContext {
  title: string
  brief: string
  prompts: Partial<Record<StepId, string>>
  closingNote?: string
}

export interface RunRecord {
  id: string
  stockId: string
  stockName: string
  /** 数据口径说明（界面、导出、个人 Agent 交接共用） */
  dataLabel?: string
  mode: 'committee5' | 'legacy12' | 'topic'
  topic?: string
  holding?: HoldingPosition
  holdingMetrics?: HoldingMetrics
  indicators: StockIndicators
  rating: Rating
  steps: Step[]
  totalCalls: number
  promptTokens: number
  completionTokens: number
  durationMs: number
  startedAt: number
}

export interface ChatOptions {
  signal?: AbortSignal
  onDelta?: (delta: string) => void
  maxTokens?: number
}

export type ChatFn = (
  messages: ChatMessage[],
  opts?: ChatOptions,
) => Promise<{ text: string; usage: ChatUsage | null }>

export type PipelineEvent =
  | { type: 'step-start'; step: Step }
  | { type: 'step-delta'; id: StepId; text: string }
  | { type: 'step-done'; step: Step }
  | { type: 'step-error'; id: StepId; error: Error }
  | { type: 'guardrail'; rating: Rating }
  | { type: 'done'; record: RunRecord }
