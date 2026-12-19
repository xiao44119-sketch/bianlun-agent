import { useCallback, useEffect, useRef, useState } from 'react'
import type { HoldingPosition, Stock } from '../../types'
import { isRechargeFailure, TokenDanceError } from '../../lib/tokendance'
import {
  COMMITTEE_STEP_DEFS,
  LEGACY_STEP_DEFS,
  createInitialSteps,
  runPipeline,
} from '../../agent/pipeline'
import { addRunRecord } from '../../agent/runLog'
import type { PipelineEvent, Rating, RunRecord, Step, TopicContext } from '../../agent/types'

export type RunState = 'idle' | 'running' | 'done' | 'error'

export interface AgentRun {
  state: RunState
  steps: Step[]
  rating: Rating | null
  record: RunRecord | null
  error: TokenDanceError | null
  needsRecharge: boolean
  totalCalls: number
  promptTokens: number
  completionTokens: number
  durationMs: number
}

const EMPTY: AgentRun = {
  state: 'idle',
  steps: [],
  rating: null,
  record: null,
  error: null,
  needsRecharge: false,
  totalCalls: 0,
  promptTokens: 0,
  completionTokens: 0,
  durationMs: 0,
}

export function useAgentRun(
  stock: Stock,
  rounds: number,
  topic?: TopicContext,
  holding?: HoldingPosition,
  mode: 'committee5' | 'legacy12' = 'committee5',
) {
  const [run, setRun] = useState<AgentRun>(EMPTY)
  const controllerRef = useRef<AbortController | null>(null)

  const stop = useCallback(() => {
    controllerRef.current?.abort()
    controllerRef.current = null
  }, [])

  const start = useCallback(
    async (fresh: boolean) => {
      stop()
      const controller = new AbortController()
      controllerRef.current = controller

      const activeDefs = topic
        ? LEGACY_STEP_DEFS.filter((d) => !(rounds === 1 && d.id.endsWith(':r2')))
        : mode === 'committee5'
          ? COMMITTEE_STEP_DEFS
          : LEGACY_STEP_DEFS.filter((d) => !(rounds === 1 && d.id.endsWith(':r2')))

      const resume = fresh
        ? undefined
        : {
            steps: run.steps,
            totalCalls: run.totalCalls,
            promptTokens: run.promptTokens,
            completionTokens: run.completionTokens,
          }

      setRun({
        ...EMPTY,
        state: 'running',
        steps: fresh ? createInitialSteps(activeDefs) : run.steps.map((s) => ({ ...s })),
        totalCalls: fresh ? 0 : run.totalCalls,
        promptTokens: fresh ? 0 : run.promptTokens,
        completionTokens: fresh ? 0 : run.completionTokens,
      })

      const onEvent = (e: PipelineEvent) => {
        if (controller.signal.aborted) return
        setRun((prev) => {
          const steps = prev.steps.map((s) => ({ ...s }))
          if (e.type === 'step-start') {
            const step = steps.find((s) => s.id === e.step.id)
            if (step) {
              step.status = 'running'
              step.startedAt = e.step.startedAt
            }
          } else if (e.type === 'step-delta') {
            const step = steps.find((s) => s.id === e.id)
            if (step) step.text = e.text
          } else if (e.type === 'step-done') {
            const step = steps.find((s) => s.id === e.step.id)
            if (step) {
              step.status = 'done'
              step.text = e.step.text
              step.durationMs = e.step.durationMs
              step.attempt = e.step.attempt
              step.promptTokens = e.step.promptTokens
              step.completionTokens = e.step.completionTokens
            }
          } else if (e.type === 'step-error') {
            const step = steps.find((s) => s.id === e.id)
            if (step) step.status = 'failed'
          } else if (e.type === 'done') {
            return {
              ...prev,
              rating: e.record.rating,
              record: e.record,
              steps,
              state: 'done',
              totalCalls: e.record.totalCalls,
              promptTokens: e.record.promptTokens,
              completionTokens: e.record.completionTokens,
              durationMs: e.record.durationMs,
              error: null,
              needsRecharge: false,
            }
          }
          return { ...prev, steps }
        })
      }

      try {
        const record = await runPipeline(stock, {
          signal: controller.signal,
          resume,
          mode: topic ? 'legacy12' : mode,
          rounds,
          holding,
          onEvent,
          topic,
        })
        addRunRecord(record)
        setRun((prev) => ({
          ...prev,
          rating: record.rating,
          record,
          steps: record.steps,
          state: 'done',
          totalCalls: record.totalCalls,
          promptTokens: record.promptTokens,
          completionTokens: record.completionTokens,
          durationMs: record.durationMs,
          error: null,
          needsRecharge: false,
        }))
      } catch (error) {
        if (controller.signal.aborted || (error instanceof TokenDanceError && error.kind === 'cancelled')) return
        const err = error instanceof TokenDanceError ? error : new TokenDanceError((error as Error).message ?? '模型调用失败')
        setRun((prev) => ({ ...prev, state: 'error', error: err, needsRecharge: isRechargeFailure(err) }))
      } finally {
        if (controllerRef.current === controller) controllerRef.current = null
      }
    },
    [stock, rounds, topic, holding, mode, run.steps, run.totalCalls, run.promptTokens, run.completionTokens, stop],
  )

  const reset = useCallback(() => {
    stop()
    setRun(EMPTY)
  }, [stop])

  useEffect(() => () => stop(), [stop])

  useEffect(() => {
    reset()
  }, [stock.code, stock.price, mode, reset])

  return { run, start, reset, continue: (fresh: boolean) => start(fresh) }
}
