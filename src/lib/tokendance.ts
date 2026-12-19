import type { ChatMessage } from '../types'
import { SseParser } from './sse'

export const DEFAULT_APP_ID = '01MA657SZZ0HA2ZH0X05TFC4X1'
export const DEFAULT_APP_URL = `https://tokendance.space/apps/${DEFAULT_APP_ID}`
export const TOKENDANCE_GATEWAY = 'https://tokendance.space/gateway'
export const TOKENDANCE_PORTAL = 'https://tokendance.space/portal/api/v1'
export const MODEL_OPTIONS = [
  { value: 'deepseek-flash-latest', label: 'deepseek-flash-latest · 官方默认主力' },
  { value: 'deepseek-v4.1-flash', label: 'deepseek-v4.1-flash · 高速通道' },
  { value: 'deepseek-v4-flash-0731', label: 'deepseek-v4-flash-0731 · 0731 稳定版' },
  { value: 'qwen3.8-flash', label: 'qwen3.8-flash · 千问高速多模态' },
] as const

const APP_URL_STORAGE_KEY = 'bianlun_td_app_url'
const PKCE_VERIFIER_KEY = 'bianlun_td_pkce_verifier'

export let MODEL_ID = 'deepseek-flash-latest'

/** 当前应用未开通应用定价白名单时按官方要求不传 X-App-Pricing / appPricing */
export const APP_PRICING = false

// 严格遵循 TokenDance 安全规范：API Key 仅驻留当前页面内存，绝不写 localStorage / sessionStorage！
let sessionApiKey = ''
let forceSimOverride: boolean | null = null

export type TokenDanceErrorKind =
  | 'unauth'
  | 'recharge'
  | 'reauth'
  | 'quota'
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
  const rec = (recoveryAction ?? '').toLowerCase()
  if (rec === 'top_up_balance') return 'recharge'
  if (rec === 'reauthorize_api_key') return 'reauth'
  if (rec === 'api_key_quota') return 'quota'
  const hay = `${code ?? ''} ${message} ${rec}`.toLowerCase()
  if (code === 'unauth' || code === 'no_platform' || status === 401) return 'unauth'
  if (/余额|insufficient|balance/.test(hay) || status === 402) return 'recharge'
  if (/quota|额度/.test(hay)) return 'quota'
  if (code === 'cancelled' || code === 'aborted' || message.includes('AbortError')) return 'cancelled'
  if (code === 'rate_limit' || code === 'ratelimit' || status === 429) return 'rate_limit'
  if (code === 'network' || message.includes('network')) return 'network'
  if (status !== null && status >= 500) return 'server'
  if (code === 'empty_response' || code === 'parse') return 'parse'
  return 'unknown'
}

export function isHostedPlatform(): boolean {
  if (typeof window === 'undefined') return false
  return window.parent !== window && typeof window.tokendance === 'object' && typeof window.tokendance.fetch === 'function'
}

export function getAppUrl(): string {
  if (typeof window === 'undefined') return DEFAULT_APP_URL
  try {
    return localStorage.getItem(APP_URL_STORAGE_KEY)?.trim() || DEFAULT_APP_URL
  } catch {
    return DEFAULT_APP_URL
  }
}

export function setAppUrl(url: string): string {
  const clean = url.trim() || DEFAULT_APP_URL
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(APP_URL_STORAGE_KEY, clean)
    } catch {
      // ignore storage errors
    }
  }
  notifyListeners()
  return clean
}

export function getModelId(): string {
  return MODEL_ID
}

export function setModelId(model: string): void {
  if (model.trim()) {
    MODEL_ID = model.trim()
    notifyListeners()
  }
}

export function maskApiKey(key: string): string {
  const k = key.trim()
  if (!k) return ''
  if (k.length <= 10) return '****'
  return `${k.slice(0, 6)}...${k.slice(-4)}`
}

export function getWalletSnapshot() {
  const hosted = isHostedPlatform()
  const hasKey = Boolean(sessionApiKey)
  return {
    connected: hosted || hasKey,
    mode: hosted ? ('hosted' as const) : hasKey ? ('oauth' as const) : ('unauth' as const),
    keyMasked: maskApiKey(sessionApiKey),
    appUrl: getAppUrl(),
    model: MODEL_ID,
    mockMode: isMockMode(),
  }
}

/**
 * 演示模式判定：
 * - 若已连接真实 TokenPay（托管 iframe 或 PKCE OAuth 内存 Key）且未手动锁定演练态，自动走真实扣费！
 * - 未连接时，若处于 DEV 或 URL 带 ?mock=1 则走高拟真离线演示。
 */
export function isMockMode(): boolean {
  if (forceSimOverride !== null) return forceSimOverride
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('mock')) {
    return !(isHostedPlatform() || Boolean(sessionApiKey))
  }
  if (isHostedPlatform() || Boolean(sessionApiKey)) return false
  return Boolean(import.meta.env?.DEV)
}

export function setMockModeOverride(val: boolean | null): void {
  forceSimOverride = val
  notifyListeners()
}

let connected = isHostedPlatform()
const listeners = new Set<() => void>()

function notifyListeners(): void {
  listeners.forEach((l) => l())
}

export function getConnected(): boolean {
  return isHostedPlatform() || Boolean(sessionApiKey) || connected
}

export function setConnected(value: boolean): void {
  connected = value
  notifyListeners()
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
  return (
    err instanceof TokenDanceError &&
    (err.kind === 'recharge' || err.kind === 'reauth' || err.kind === 'quota' || err.kind === 'unauth')
  )
}

export function setSessionApiKey(key: string): void {
  sessionApiKey = key.trim()
  if (sessionApiKey) {
    forceSimOverride = false
    setConnected(true)
  } else {
    setConnected(isHostedPlatform())
  }
}

export function logoutTokenPay(): void {
  sessionApiKey = ''
  setConnected(isHostedPlatform())
}

function base64url(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i])
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function createPkcePair(): Promise<{ verifier: string; challenge: string }> {
  const raw = new Uint8Array(32)
  crypto.getRandomValues(raw)
  const verifier = base64url(raw)
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  const challenge = base64url(new Uint8Array(digest))
  return { verifier, challenge }
}

/** 发起官方 PKCE S256 OAuth 授权跳转（自动携带当前绑定的 App URL 归因） */
export async function startOAuthLogin(): Promise<void> {
  if (isHostedPlatform()) {
    setConnected(true)
    return
  }
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new TokenDanceError('当前浏览环境不支持 WebCrypto S256 PKCE，请通过 localhost / 127.0.0.1 或 HTTPS 打开。', {
      code: 'no_crypto',
      kind: 'unauth',
    })
  }
  const { verifier, challenge } = await createPkcePair()
  sessionStorage.setItem(PKCE_VERIFIER_KEY, verifier)
  const callbackUrl = `${window.location.origin}${window.location.pathname}`
  const appUrl = getAppUrl()
  const keyName = appUrl === DEFAULT_APP_URL ? 'c' : 'bianlun-agent'
  const qs = new URLSearchParams({
    callback_url: callbackUrl,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    app_url: appUrl,
    key_name: keyName,
  })
  window.location.href = `https://tokendance.space/auth?${qs.toString()}`
}

/** 启动时处理 TokenDance OAuth 回调 ?code=... 并直接在内存换取 API Key（绝不写 localStorage） */
export async function handleOAuthCallback(): Promise<{
  handled: boolean
  ok?: boolean
  message?: string
}> {
  if (typeof window === 'undefined') return { handled: false }
  const params = new URLSearchParams(window.location.search)
  const errParam = params.get('error')
  const code = params.get('code')
  if (!errParam && !code) return { handled: false }

  // 立刻清理 URL，防止 code 滞留历史记录，并顺手去掉 ?mock=1 切回实扣真机模式
  try {
    params.delete('code')
    params.delete('error')
    params.delete('mock')
    const cleanQ = params.toString()
    const cleanUrl = `${window.location.pathname}${cleanQ ? `?${cleanQ}` : ''}${window.location.hash || ''}`
    window.history.replaceState({}, document.title, cleanUrl)
  } catch {
    // ignore history errors
  }

  const verifier = sessionStorage.getItem(PKCE_VERIFIER_KEY) || ''
  sessionStorage.removeItem(PKCE_VERIFIER_KEY)

  if (errParam === 'access_denied') {
    return { handled: true, ok: false, message: '您已取消本次 TokenPay OAuth 授权。' }
  }
  if (!code || !verifier) {
    return { handled: true, ok: false, message: '缺少 OAuth 授权码或 PKCE 校验码，请重新点击连接钱包。' }
  }

  try {
    const resp = await fetch(`${TOKENDANCE_PORTAL}/auth/keys`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code,
        code_verifier: verifier,
        code_challenge_method: 'S256',
      }),
    })
    const data = (await resp.json().catch(() => ({}))) as { key?: string; message?: string; error?: string }
    if (!resp.ok || !data.key) {
      return {
        handled: true,
        ok: false,
        message: data.message || data.error || `换取 TokenPay Key 失败 (HTTP ${resp.status})`,
      }
    }
    setSessionApiKey(String(data.key))
    return {
      handled: true,
      ok: true,
      message: `TokenPay 钱包已连接（内存安全托管 ${maskApiKey(data.key)} · 已自动切至实扣真机模式）`,
    }
  } catch (e) {
    return {
      handled: true,
      ok: false,
      message: `TokenPay 授权交换网络失败：${e instanceof Error ? e.message : String(e)}`,
    }
  }
}

export async function queryTokenPayBalance(): Promise<{
  ok: boolean
  text: string
}> {
  if (isHostedPlatform()) {
    return { ok: true, text: '当前运行于 TokenDance 托管环境，余额与扣费由宿主页自动管理，可在官方钱包页查看明细。' }
  }
  if (!sessionApiKey) {
    return { ok: false, text: '尚未连接 TokenPay 钱包，请先点击「连接我的 TokenPay 钱包 (PKCE)」。' }
  }
  const resp = await fetch(`${TOKENDANCE_PORTAL}/user/balance`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${sessionApiKey}` },
  })
  const data = (await resp.json().catch(() => ({}))) as {
    balance?: { balance?: number; credits?: number; credits_used?: number }
    credits?: number
    credits_used?: number
    message?: string
  }
  if (!resp.ok) {
    throw new TokenDanceError(data.message || `查询余额失败 (HTTP ${resp.status})`, {
      status: resp.status,
      recoveryAction: resp.headers.get('TokenDance-Recovery-Action'),
      kind: classify(undefined, resp.status, data.message || '', resp.headers.get('TokenDance-Recovery-Action')),
    })
  }
  const b = data.balance ?? data
  const avail = Number(b.balance ?? b.credits ?? 0)
  const total = Number(b.credits ?? avail)
  const used = Number(b.credits_used ?? 0)
  return {
    ok: true,
    text: `可用余额：¥${(avail / 1_000_000).toFixed(4)}（总额 ¥${(total / 1_000_000).toFixed(4)} · 已消耗 ¥${(used / 1_000_000).toFixed(5)}）`,
  }
}

export async function redeemTokenPayCode(code: string): Promise<string> {
  const clean = code.trim()
  if (!clean) throw new TokenDanceError('请输入兑换码', { code: 'empty_code', kind: 'unknown' })
  if (!sessionApiKey) {
    throw new TokenDanceError('请先连接 TokenPay 钱包后再核销兑换码', { code: 'unauth', kind: 'unauth' })
  }
  const resp = await fetch(`${TOKENDANCE_PORTAL}/redemption/redeem`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${sessionApiKey}`,
    },
    body: JSON.stringify({ code: clean }),
  })
  const data = (await resp.json().catch(() => ({}))) as { message?: string; error?: string }
  if (!resp.ok) {
    throw new TokenDanceError(data.message || data.error || `核销失败 (HTTP ${resp.status})`, {
      status: resp.status,
      kind: classify(undefined, resp.status, data.message || '', null),
    })
  }
  return data.message || '额度兑换码核销成功！'
}

export function openTokenDanceUrl(url: string): void {
  if (isHostedPlatform() && window.tokendance?.open) {
    void window.tokendance.open(url)
  } else {
    window.open(url, '_blank', 'noopener')
  }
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
    temperature: 0.72,
    ...(stream ? { stream: true, stream_options: { include_usage: true } } : {}),
  })
}

async function requestChat(
  messages: ChatMessage[],
  opts: { signal?: AbortSignal; maxTokens?: number; stream?: boolean },
): Promise<Response> {
  const body = buildBody(messages, opts.maxTokens ?? 260, opts.stream ?? false)

  // 通道 1：TokenDance 官方托管 iframe（全自动归因 + 宿主页余额续跑）
  if (isHostedPlatform() && window.tokendance) {
    try {
      return await window.tokendance.fetch('/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        ...(opts.signal ? { signal: opts.signal } : {}),
      })
    } catch (error) {
      throw toTokenDanceError(error)
    }
  }

  // 通道 2：本地 / 独立部署 PKCE OAuth 内存 Key 直连 TokenDance 网关（携带 X-App-URL 归因头）
  if (sessionApiKey) {
    try {
      return await fetch(`${TOKENDANCE_GATEWAY}/v1/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionApiKey}`,
          'X-App-URL': getAppUrl(),
        },
        body,
        ...(opts.signal ? { signal: opts.signal } : {}),
      })
    } catch (error) {
      throw toTokenDanceError(error)
    }
  }

  throw new TokenDanceError('请先点击右上角「TokenPay」完成 OAuth 授权，或通过 TokenDance 托管链接打开。', {
    code: 'unauth',
    status: 401,
    recoveryAction: 'reauthorize_api_key',
    kind: 'unauth',
  })
}

async function ensureOk(response: Response): Promise<void> {
  if (response.ok) return
  const rec = response.headers.get('TokenDance-Recovery-Action')
  if (rec === 'reauthorize_api_key') {
    logoutTokenPay()
  }
  const errBody = await response.json().catch(() => null)
  const bodyMsg = extractNonStreamResult(errBody).errorMessage
  const msg =
    rec === 'top_up_balance'
      ? 'TokenPay 账户余额不足，请充值后断点续跑'
      : rec === 'reauthorize_api_key'
        ? 'TokenPay 密钥已失效或被禁用，请重新 OAuth 授权'
        : rec === 'api_key_quota'
          ? '本周期 API Key 额度已达上限，请等待重置或重新授权'
          : bodyMsg
            ? `模型调用失败（HTTP ${response.status}）：${bodyMsg}`
            : `模型调用失败（HTTP ${response.status}）`
  throw new TokenDanceError(msg, {
    status: response.status,
    recoveryAction: rec,
    kind: classify(undefined, response.status, msg, rec),
  })
}

function normalizeUsage(raw: unknown): ChatUsage | null {
  if (!raw || typeof raw !== 'object') return null
  const u = raw as Record<string, unknown>
  const promptTokens = Number(u.promptTokens ?? u.prompt_tokens ?? u.input_tokens)
  const completionTokens = Number(u.completionTokens ?? u.completion_tokens ?? u.output_tokens)
  const totalTokens = Number(u.totalTokens ?? u.total_tokens)
  const res: ChatUsage = {}
  if (Number.isFinite(promptTokens)) res.promptTokens = promptTokens
  if (Number.isFinite(completionTokens)) res.completionTokens = completionTokens
  if (Number.isFinite(totalTokens)) res.totalTokens = totalTokens
  else if (res.promptTokens !== undefined && res.completionTokens !== undefined) {
    res.totalTokens = res.promptTokens + res.completionTokens
  }
  return Object.keys(res).length > 0 ? res : null
}

function extractTextContent(val: unknown): string {
  if (typeof val === 'string') return val
  if (Array.isArray(val)) {
    return val
      .map((part) => {
        if (typeof part === 'string') return part
        if (part && typeof part === 'object') {
          const p = part as Record<string, unknown>
          if (typeof p.text === 'string') return p.text
          if (typeof p.content === 'string') return p.content
        }
        return ''
      })
      .join('')
  }
  return ''
}

function extractNonStreamResult(data: unknown): {
  content: string
  reasoning: string
  usage: ChatUsage | null
  errorMessage: string | null
  finishReason: string | null
} {
  if (!data || typeof data !== 'object') {
    return { content: '', reasoning: '', usage: null, errorMessage: null, finishReason: null }
  }
  const obj = data as Record<string, unknown>
  const errObj = obj.error as Record<string, unknown> | string | undefined
  const errorMessage =
    typeof errObj === 'string'
      ? errObj
      : errObj && typeof errObj === 'object' && typeof errObj.message === 'string'
        ? errObj.message
        : typeof obj.message === 'string' && !obj.choices
          ? obj.message
          : null
  const choices = Array.isArray(obj.choices) ? (obj.choices as Array<Record<string, unknown>>) : []
  const first = choices[0]
  const msg = (first?.message ?? first?.delta ?? {}) as Record<string, unknown>
  const content = extractTextContent(msg.content) || extractTextContent(first?.text)
  const reasoning = extractTextContent(msg.reasoning_content ?? msg.reasoning)
  const finishReason = typeof first?.finish_reason === 'string' ? first.finish_reason : null
  const usage = normalizeUsage(first?.usage ?? obj.usage)
  return { content, reasoning, usage, errorMessage, finishReason }
}

/** 非流式对话：返回完整文本（支持多模态截图 OCR 及流式空回退）。 */
export async function callChat(
  messages: ChatMessage[],
  opts: { signal?: AbortSignal; maxTokens?: number } = {},
): Promise<string> {
  const res = await callChatWithMeta(messages, opts)
  return res.text
}

async function callChatWithMeta(
  messages: ChatMessage[],
  opts: { signal?: AbortSignal; maxTokens?: number } = {},
): Promise<{ text: string; usage: ChatUsage | null }> {
  const response = await requestChat(messages, { ...opts, maxTokens: opts.maxTokens ?? 1200, stream: false })
  await ensureOk(response)
  const data = await response.json().catch(() => null)
  const extracted = extractNonStreamResult(data)
  if (extracted.errorMessage) {
    throw new TokenDanceError(extracted.errorMessage, {
      code: 'upstream_error',
      kind: classify('upstream_error', response.status, extracted.errorMessage, null),
    })
  }
  const finalText = extracted.content.trim()
  if (!finalText) {
    const hint = extracted.reasoning
      ? `模型（${MODEL_ID}）思考占满输出上限（finish=${extracted.finishReason ?? 'length'}），请切换高速通道或重试`
      : `模型（${MODEL_ID}）未返回有效内容（finish=${extracted.finishReason ?? 'empty'}）`
    throw new TokenDanceError(hint, { code: 'empty_response', kind: 'parse' })
  }
  setConnected(true)
  return { text: finalText, usage: extracted.usage }
}

/** 流式对话：逐字回调 onDelta，自动兼容非 SSE JSON 响应、深度思考模型及流式空回退。 */
export async function chatStream(
  messages: ChatMessage[],
  opts: { signal?: AbortSignal; onDelta?: (delta: string) => void; maxTokens?: number } = {},
): Promise<{ text: string; usage: ChatUsage | null; streamed: boolean }> {
  const maxTokens = Math.max(opts.maxTokens ?? 1200, 1000)
  const response = await requestChat(messages, { ...opts, maxTokens, stream: true })
  await ensureOk(response)

  const contentType = (response.headers.get('content-type') ?? '').toLowerCase()
  const isJsonBody = contentType.includes('application/json')

  if (!response.body || isJsonBody) {
    const data = await response.json().catch(() => null)
    const extracted = extractNonStreamResult(data)
    if (extracted.errorMessage) {
      throw new TokenDanceError(extracted.errorMessage, {
        code: 'upstream_error',
        kind: classify('upstream_error', response.status, extracted.errorMessage, null),
      })
    }
    if (extracted.content.trim()) {
      const cleaned = extracted.content.trim()
      opts.onDelta?.(cleaned)
      setConnected(true)
      setStreamAvailable(false)
      return { text: cleaned, usage: extracted.usage, streamed: false }
    }
    // 若非流式 JSON 仍无 content（如思考耗尽上限），加宽上限重试一次
    const fallback = await callChatWithMeta(messages, { signal: opts.signal, maxTokens: Math.max(maxTokens * 2, 2400) })
    opts.onDelta?.(fallback.text)
    setStreamAvailable(false)
    return { text: fallback.text, usage: fallback.usage, streamed: false }
  }

  let text = ''
  let reasoningText = ''
  let rawAll = ''
  let sseErrorMessage: string | null = null
  let usage: ChatUsage | null = null

  const parser = new SseParser((data) => {
    if (data === '[DONE]') return
    try {
      const json = JSON.parse(data) as Record<string, unknown>
      const errObj = json.error as Record<string, unknown> | string | undefined
      if (errObj) {
        sseErrorMessage =
          typeof errObj === 'string'
            ? errObj
            : typeof errObj.message === 'string'
              ? errObj.message
              : JSON.stringify(errObj)
        return
      }
      const choices = Array.isArray(json.choices) ? (json.choices as Array<Record<string, unknown>>) : []
      const first = choices[0]
      const deltaObj = (first?.delta ?? first?.message ?? {}) as Record<string, unknown>
      const delta = extractTextContent(deltaObj.content) || extractTextContent(first?.text)
      if (delta) {
        text += delta
        opts.onDelta?.(delta)
      }
      const rDelta = extractTextContent(deltaObj.reasoning_content ?? deltaObj.reasoning)
      if (rDelta) reasoningText += rDelta
      const u = normalizeUsage(first?.usage ?? json.usage)
      if (u) usage = u
    } catch {
      // 忽略半条 JSON，等待后续 chunk
    }
  })

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    rawAll += value
    parser.push(value)
  }
  parser.flush()

  if (sseErrorMessage) {
    throw new TokenDanceError(sseErrorMessage, {
      code: 'upstream_error',
      kind: classify('upstream_error', null, sseErrorMessage, null),
    })
  }

  // 兜底 1：某些网关忽略了 text/event-stream 头直接返回整包 JSON
  if (!text.trim() && rawAll.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(rawAll) as unknown
      const extracted = extractNonStreamResult(parsed)
      if (extracted.errorMessage) {
        throw new TokenDanceError(extracted.errorMessage, {
          code: 'upstream_error',
          kind: classify('upstream_error', null, extracted.errorMessage, null),
        })
      }
      if (extracted.content.trim()) {
        const cleaned = extracted.content.trim()
        opts.onDelta?.(cleaned)
        setConnected(true)
        setStreamAvailable(false)
        return { text: cleaned, usage: extracted.usage ?? usage, streamed: false }
      }
    } catch (err) {
      if (err instanceof TokenDanceError) throw err
    }
  }

  // 兜底 2：流式响应为空（例如思考模型把 reasoning 吃满或代理吞流），自动以更大上限回退非流式补救一次！
  if (!text.trim()) {
    const fallbackMax = reasoningText ? Math.max(maxTokens * 2, 2800) : Math.max(maxTokens, 1600)
    const fallback = await callChatWithMeta(messages, { signal: opts.signal, maxTokens: fallbackMax })
    opts.onDelta?.(fallback.text)
    setStreamAvailable(false)
    return { text: fallback.text, usage: fallback.usage ?? usage, streamed: false }
  }

  setConnected(true)
  setStreamAvailable(true)
  return { text: text.trim(), usage, streamed: true }
}

export async function checkConnection(): Promise<boolean> {
  if (isHostedPlatform() && window.tokendance) {
    const response = await window.tokendance.fetch('/v1/models')
    if (!response.ok) {
      throw new TokenDanceError(`托管连接检查失败（${response.status}）`, {
        status: response.status,
        kind: classify(undefined, response.status, '', null),
      })
    }
    setConnected(true)
    return true
  }
  if (sessionApiKey) {
    const res = await queryTokenPayBalance()
    if (res.ok) {
      setConnected(true)
      return true
    }
  }
  throw new TokenDanceError('尚未连接 TokenPay 钱包，请在弹窗中一键完成 OAuth 授权。', {
    code: 'unauth',
    kind: 'unauth',
  })
}
