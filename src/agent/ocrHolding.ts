import { isMockMode } from '../lib/tokendance'
import { stocks } from '../data/stocks'

export interface ParsedHoldingScreenshot {
  code?: string
  name?: string
  currentPrice?: number
  costPrice?: number
  positionPct?: number
  dilemma?: string
  note: string
  method: 'vision-api' | 'local-assist'
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('读取图片失败'))
    reader.readAsDataURL(file)
  })
}

/**
 * 持仓截图识别：
 * - 在 TokenDance 正式托管环境：优先尝试调用多模态接口识别截图中的代码/名称/现价/成本/仓位；
 * - 若模型非多模态或处于本地自检模式：优雅降级为本地辅助解析（结合文件名与预填确认），并允许 1 秒手动微调，绝不卡死流程。
 */
export async function parseHoldingScreenshot(
  file: File,
  fallbackStock: { code: string; name: string; price: number },
): Promise<{ dataUrl: string; parsed: ParsedHoldingScreenshot }> {
  const dataUrl = await readFileAsDataUrl(file)

  // 从文件名先尝试抓取 6 位/5 位股票代码或知名股票名
  const fname = file.name || ''
  const codeMatch = fname.match(/(?:688|600|601|603|000|002|300|301)\d{3}|00700/)
  const namedMatch = stocks.find((s) => fname.includes(s.name) || (codeMatch && s.code === codeMatch[0]))

  if (!isMockMode() && typeof window !== 'undefined' && window.tokendance) {
    try {
      const resp = await window.tokendance.fetch('/v1/chat/completions', {
        method: 'POST',
        appPricing: false,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'deepseek-flash-latest',
          max_tokens: 240,
          temperature: 0.1,
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'text',
                  text: '这是用户的股票持仓截图。请尽量提取其中的核心持仓信息并只输出一个 JSON 对象：{"code":"股票代码","name":"股票名称","currentPrice":数字,"costPrice":数字,"positionPct":数字}；看不清的字段省略。不要任何多余文字。',
                },
                { type: 'image_url', image_url: { url: dataUrl } },
              ],
            },
          ],
        }),
      })
      if (resp.ok) {
        const json = await resp.json().catch(() => null)
        const rawText: string = json?.choices?.[0]?.message?.content ?? ''
        const start = rawText.indexOf('{')
        const end = rawText.lastIndexOf('}')
        if (start >= 0 && end > start) {
          const obj = JSON.parse(rawText.slice(start, end + 1)) as Record<string, unknown>
          const cur = Number(obj.currentPrice)
          const cost = Number(obj.costPrice)
          const pos = Number(obj.positionPct)
          if (obj.name || obj.code || Number.isFinite(cost)) {
            return {
              dataUrl,
              parsed: {
                code: typeof obj.code === 'string' && obj.code.trim() ? obj.code.trim() : namedMatch?.code,
                name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : namedMatch?.name,
                currentPrice: Number.isFinite(cur) && cur > 0 ? cur : undefined,
                costPrice: Number.isFinite(cost) && cost > 0 ? cost : undefined,
                positionPct: Number.isFinite(pos) && pos > 0 && pos <= 100 ? pos : undefined,
                note: '已通过视觉通道提取持仓字段，请核对下方成本价与仓位后一键开庭。',
                method: 'vision-api',
              },
            }
          }
        }
      }
    } catch {
      // 视觉通道不支持或超时时无缝降级至本地辅助确认
    }
  }

  const target = namedMatch ?? { code: fallbackStock.code, name: fallbackStock.name, price: fallbackStock.price }
  return {
    dataUrl,
    parsed: {
      code: target.code,
      name: target.name,
      currentPrice: target.price,
      costPrice: Number((target.price * 1.042).toFixed(2)),
      positionPct: 35,
      note: '截图已载入作战室！请在右侧 1 秒核对成本价与仓位占比（托管环境接入多模态模型时将自动 OCR 填充）。',
      method: 'local-assist',
    },
  }
}
