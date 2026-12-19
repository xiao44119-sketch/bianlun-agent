import { describe, expect, it } from 'vitest'
import { SseParser } from '../src/lib/sse'

describe('SseParser', () => {
  it('extracts data lines across chunk boundaries', () => {
    const seen: string[] = []
    const parser = new SseParser((d) => seen.push(d))
    parser.push('data: {"a":1}\n')
    parser.push('data: {"b":2}\ndata: [DONE]\n')
    parser.flush()
    expect(seen).toEqual(['{"a":1}', '{"b":2}', '[DONE]'])
  })

  it('ignores non-data lines and handles CRLF', () => {
    const seen: string[] = []
    const parser = new SseParser((d) => seen.push(d))
    parser.push('event: message\r\ndata: hello\r\n')
    parser.flush()
    expect(seen).toEqual(['hello'])
  })

  it('flush emits trailing data without newline', () => {
    const seen: string[] = []
    const parser = new SseParser((d) => seen.push(d))
    parser.push('data: tail')
    parser.flush()
    expect(seen).toEqual(['tail'])
  })
})
