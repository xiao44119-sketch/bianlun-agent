import { afterEach, describe, expect, it, vi } from 'vitest'
import { chatStream, logoutTokenPay, setSessionApiKey } from '../src/lib/tokendance'
import { resolveUserQuery } from '../src/agent/queryResolver'
import { maxTokensFor } from '../src/agent/roles'

function makeStreamResponse(chunks: string[], contentType = 'text/event-stream; charset=utf-8'): Response {
  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const c of chunks) controller.enqueue(encoder.encode(c))
      controller.close()
    },
  })
  return new Response(stream, { status: 200, headers: { 'Content-Type': contentType } })
}

describe('tokendance live streaming resilience', () => {
  afterEach(() => {
    logoutTokenPay()
    vi.restoreAllMocks()
  })

  it('直接兼容网关返回 application/json 非流式响应，并正确标准化 snake_case usage', async () => {
    setSessionApiKey('sk-test-tokenpay-live-123456')
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: '🔥 多头观点清晰！(•̀ᴗ•́)و' }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 320, completion_tokens: 95, total_tokens: 415 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    )

    const deltas: string[] = []
    const res = await chatStream([{ role: 'user', content: 'test' }], {
      onDelta: (d) => deltas.push(d),
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(res.text).toBe('🔥 多头观点清晰！(•̀ᴗ•́)و')
    expect(res.usage).toEqual({ promptTokens: 320, completionTokens: 95, totalTokens: 415 })
    expect(deltas.join('')).toBe('🔥 多头观点清晰！(•̀ᴗ•́)و')
  })

  it('当思考模型在流式阶段耗尽 reasoning_content 导致 content 为空时，自动加宽上限回退非流式补救成功', async () => {
    setSessionApiKey('sk-test-tokenpay-live-123456')
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        makeStreamResponse([
          'data: {"choices":[{"delta":{"reasoning_content":"让我思考一下狗狗币..."},"finish_reason":null}]}\n\n',
          'data: {"choices":[{"delta":{},"finish_reason":"length"}]}\n\n',
          'data: [DONE]\n\n',
        ]),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: '🧊 狗狗币波动极大，轻仓试错！(¬_¬)' }, finish_reason: 'stop' }],
            usage: { prompt_tokens: 410, completion_tokens: 180 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )

    const res = await chatStream([{ role: 'user', content: '狗狗币怎么看' }], { maxTokens: 1000 })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(res.text).toContain('狗狗币波动极大')
    expect(res.usage?.promptTokens).toBe(410)
    expect(res.usage?.completionTokens).toBe(180)
  })

  it('当 SSE 流中返回上游 error 对象时，透出真实报错而非笼统的“模型未返回内容”', async () => {
    setSessionApiKey('sk-test-tokenpay-live-123456')
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      makeStreamResponse([
        'data: {"error":{"message":"upstream provider overloaded"}}\n\n',
      ]),
    )

    await expect(chatStream([{ role: 'user', content: 'test' }])).rejects.toThrow('upstream provider overloaded')
  })

  it('所有投委会角色的 max_tokens 上限均充足，防止思考模型耗尽输出预算', () => {
    expect(maxTokensFor('committee:bull')).toBeGreaterThanOrEqual(1000)
    expect(maxTokensFor('analyst:fundamental')).toBeGreaterThanOrEqual(1000)
    expect(maxTokensFor('manager')).toBeGreaterThanOrEqual(1500)
  })

  it('「狗狗币最近怎么样」精准解析为狗狗币 DOGE 空仓调研模式', () => {
    const resolved = resolveUserQuery('狗狗币最近怎么样')
    expect(resolved.stock.code).toBe('DOGE')
    expect(resolved.stock.name).toBe('狗狗币 DOGE')
    expect(resolved.intent).toBe('research')
  })
})
