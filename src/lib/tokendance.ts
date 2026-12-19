import type { ChatMessage } from '../types'
import { SseParser } from './sse'

export const MODEL_ID = 'deepseek-flash-latest'

/** 演示/自检模式：开发环境或 URL 带 ?mock=1 时启用，不发起真实模型调用。 */
export function isMockMode(): boolean {
  if (import.meta.env.DEV) return true
  return typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('mock')
}

/** 默认按平台价格计费；正式发布应用收费后改为 true。调用点统一从本开关取值。 */
export const APP_PRICING = false

export type TokenDanceErrorKind =
  | 'recharge'
  | 'cancelled'
  | 'rate_limit'
  | 'network'
  | 'server'
  | 'parse'
  | 'unknown'

export interface ChatUsage {
  promptTokens?: number
  completionTokens?: number
  totalTokens?: number
}

export class TokenDanceError extends Error {
  readonly code: string
  readonly status: number | null
  readonly recoveryAction: string | null
  readonly kind: TokenDanceErrorKind

  constructor(
    message: string,
    opts: {
      code?: string
      status?: number | null
      recoveryAction?: string | null
      kind?: TokenDanceErrorKind
    } = {},
  ) {
    super(message)
    this.name = 'TokenDanceError'
    this.code = opts.code ?? 'unknown'
    this.status = opts.status ?? null
    this.recoveryAction = opts.recoveryAction ?? null
    this.kind = opts.kind ?? 'unknown'
  }
}

function classify(
  code: string | undefined,
  status: number | null,
  message: string,
  recoveryAction: string | null,
): TokenDanceErrorKind {
  const hay = `${code ?? ''} ${message} ${recoveryAction ?? ''}`.toLowerCase()
  if (/余额|insufficient|balance|quota|额度/.test(hay)) return 'recharge'
  if (code === 'cancelled' || code === 'aborted' || message.includes('AbortError')) return 'cancelled'
  if (code === 'rate_limit' || code === 'ratelimit' || status === 429) return 'rate_limit'
  if (code === 'network' || message.includes('network')) return 'network'
  if (status !== null && status >= 500) return 'server'
  if (code === 'empty_response' || code === 'parse') return 'parse'
  return 'unknown'
}

let connected = false
const listeners = new Set<() => void>()

export function getConnected(): boolean {
  return connected
}

export function setConnected(value: boolean): void {
  if (connected === value) return
  connected = value
  listeners.forEach((l) => l())
}

export function subscribeConnected(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

let streamAvailable = true
const streamListeners = new Set<() => void>()

export function isStreamAvailable(): boolean {
  return streamAvailable
}

export function setStreamAvailable(value: boolean): void {
  if (streamAvailable === value) return
  streamAvailable = value
  streamListeners.forEach((l) => l())
}

export function subscribeStreamAvailable(listener: () => void): () => void {
  streamListeners.add(listener)
  return () => {
    streamListeners.delete(listener)
  }
}

export function isRechargeFailure(err: unknown): boolean {
  return err instanceof TokenDanceError && err.kind === 'recharge'
}

function getSdk(): TokenDanceSDK {
  if (typeof window === 'undefined' || !window.tokendance) {
    throw new TokenDanceError('TokenDance SDK 未加载，请通过 TokenDance 托管链接打开页面', {
      code: 'no_sdk',
      kind: 'network',
    })
  }
  return window.tokendance
}

function toTokenDanceError(err: unknown): TokenDanceError {
  if (err instanceof TokenDanceError) return err
  const code = typeof (err as { code?: unknown })?.code === 'string' ? (err as { code: string }).code : undefined
  const message = err instanceof Error ? err.message : String(err)
  return new TokenDanceError(message || '模型请求失败', {
    code,
    kind: classify(code, null, message, null),
  })
}

function buildBody(messages: ChatMessage[], maxTokens: number, stream: boolean): string {
  return JSON.stringify({
    model: MODEL_ID,
    messages,
    max_tokens: maxTokens,
    temperature: 0.8,
    ...(stream ? { stream: true, stream_options: { include_usage: true } } : {}),
  })
}

async function requestChat(
  messages: ChatMessage[],
  opts: { signal?: AbortSignal; maxTokens?: number; stream?: boolean },
): Promise<Response> {
  const sdk = getSdk()
  const body = buildBody(messages, opts.maxTokens ?? 220, opts.stream ?? false)
  try {
    return await sdk.fetch('/v1/chat/completions', {
      method: 'POST',
      appPricing: APP_PRICING,
      headers: { 'Content-Type': 'application/json' },
      body,
      ...(opts.signal ? { signal: opts.signal } : {}),
    })
  } catch (error) {
    throw toTokenDanceError(error)
  }
}

function ensureOk(response: Response): void {
  if (response.ok) return
  throw new TokenDanceError(`模型调用失败（${response.status}）`, {
    status: response.status,
    recoveryAction: response.headers.get('TokenDance-Recovery-Action'),
    kind: classify(undefined, response.status, '', response.headers.get('TokenDance-Recovery-Action')),
  })
}

/** 非流式对话：返回完整文本。 */
export async function callChat(
  messages: ChatMessage[],
  opts: { signal?: AbortSignal; maxTokens?: number } = {},
): Promise<string> {
  const response = await requestChat(messages, { ...opts, stream: false })
  ensureOk(response)
  const data = await response.json().catch(() => null)
  const content = data?.choices?.[0]?.message?.content ?? ''
  if (!content.trim()) throw new TokenDanceError('模型未返回内容', { code: 'empty_response', kind: 'parse' })
  setConnected(true)
  return content.trim()
}

/**
 * 流式对话：逐字回调 onDelta，返回完整文本与 usage。
 * 若网关 Response 无 body（不支持流式），自动降级为非流式并提示，不阻断。
 */
export async function chatStream(
  messages: ChatMessage[],
  opts: { signal?: AbortSignal; onDelta?: (delta: string) => void; maxTokens?: number } = {},
): Promise<{ text: string; usage: ChatUsage | null; streamed: boolean }> {
  const response = await requestChat(messages, { ...opts, stream: true })
  ensureOk(response)

  if (!response.body) {
    const data = await response.json().catch(() => null)
    const content = data?.choices?.[0]?.message?.content ?? ''
    if (!content.trim()) throw new TokenDanceError('模型未返回内容', { code: 'empty_response', kind: 'parse' })
    setConnected(true)
    setStreamAvailable(false)
    return { text: content.trim(), usage: null, streamed: false }
  }

  let text = ''
  let usage: ChatUsage | null = null
  const parser = new SseParser((data) => {
    if (data === '[DONE]') return
    try {
      const json = JSON.parse(data) as {
        choices?: Array<{ delta?: { content?: string }; usage?: ChatUsage }>
        usage?: ChatUsage
      }
      const delta = json.choices?.[0]?.delta?.content
      if (delta) {
        text += delta
        opts.onDelta?.(delta)
      }
      const u = json.choices?.[0]?.usage ?? json.usage
      if (u) usage = u
    } catch {
      // 忽略半条 JSON，继续等后续 chunk
    }
  })

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    parser.push(value)
  }
  parser.flush()

  if (!text.trim()) throw new TokenDanceError('模型未返回内容', { code: 'empty_response', kind: 'parse' })
  setConnected(true)
  setStreamAvailable(true)
  return { text: text.trim(), usage, streamed: true }
}

export async function checkConnection(): Promise<boolean> {
  const sdk = getSdk()
  const response = await sdk.fetch('/v1/models')
  if (!response.ok) {
    throw new TokenDanceError(`连接检查失败（${response.status}）`, {
      status: response.status,
      kind: classify(undefined, response.status, '', null),
    })
  }
  setConnected(true)
  return true
}
