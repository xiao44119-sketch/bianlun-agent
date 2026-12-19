/**
 * 极简 SSE 增量解析器：按行切分，只提取 `data:` 载荷。
 * TokenDance 网关的流式响应是标准 SSE（`data: {...}` + `data: [DONE]`）。
 */

export class SseParser {
  private buffer = ''

  constructor(private readonly onData: (data: string) => void) {}

  push(chunk: string): void {
    this.buffer += chunk
    let nl = this.buffer.indexOf('\n')
    while (nl !== -1) {
      const line = this.buffer.slice(0, nl).replace(/\r$/, '')
      this.buffer = this.buffer.slice(nl + 1)
      this.handleLine(line)
      nl = this.buffer.indexOf('\n')
    }
  }

  flush(): void {
    if (this.buffer.length > 0) {
      this.handleLine(this.buffer.replace(/\r$/, ''))
      this.buffer = ''
    }
  }

  private handleLine(line: string): void {
    if (!line.startsWith('data:')) return
    const data = line.slice('data:'.length).trim()
    if (data) this.onData(data)
  }
}
