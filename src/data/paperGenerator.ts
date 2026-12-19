import type { ChatMessage, Paper, PaperSection } from '../types'
import type { RunRecord } from '../agent/types'
import { callChat, isRechargeFailure } from '../lib/tokendance'

const subjects = [
  'A股股民情绪',
  '多智能体辩论轮数',
  '收盘后评论措辞',
  '咖啡浓度',
  '研究员的倔强程度',
]

const methods = [
  '分层随机抽样',
  '双重差分法',
  '基于评论区的语义测度',
  '一项无法公开复现的元实验',
  '作者自创且拒绝解释的指标',
]

const results = [
  '存在显著但无法解释的关联',
  '不显著，且不显著得很稳定',
  '显著性依赖于今天咖啡的浓度',
  '在统计上显著，在直觉上不可信',
  '方向明确，但方向会随样本漂移',
]

const conclusions = [
  '我们认为该结果最重要的价值，是承认我们无法解释该结果。',
  '本研究不构成任何投资建议，也不构成任何可复现性承诺。',
  '建议后续研究先想清楚问题，再决定是否继续测量。',
  '感谢每一位认真参与且最终没有改变结论的分析师。',
]

function pick<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)]
}

let seq = 0

function makePaper(source: 'real' | 'fictional', paper: Omit<Paper, 'source'>): Paper {
  return { ...paper, source }
}

/** 随机伪严肃模板兜底，标注“虚构样例”。 */
export function generatePaper(): Paper {
  const subject = pick(subjects)
  const method = pick(methods)
  const result = pick(results)
  const conclusion = pick(conclusions)
  const suffix = `第${++seq}号生成样本`

  return makePaper('fictional', {
    id: `gen-${Date.now()}`,
    title: `关于${subject}的${method}研究：一项${suffix}`,
    authors: '万机 Agent 自动写作协作体（本论文由系统生成，责任由系统与咖啡共同承担）',
    keywords: ['多智能体', 'A股', '元研究', method.slice(0, 6), '伪严肃'],
    abstract: `本文围绕${subject}展开，采用${method}，试图回答一个看似严肃的问题。实验结果呈现${result}。我们如实报告该结果，并在结论部分放弃解释，以保持学术体面的克制。`,
    sections: [
      { heading: '1 引言', body: `关于${subject}的研究已有不少，但大多执着于解释，而非诚实地描述现象。本文选择后者，并尽量让方法看起来足够专业。` },
      { heading: '2 方法', body: `本文采用${method}。该方案在技术细节上足够复杂，足以通过摘要评审，但在实际操作中，我们只做了看起来像方法的事情。` },
      { heading: '3 结果', body: `实验结果呈现${result}。我们反复检查了数据、代码与咖啡，确认这不是操作失误，而是现象本身。` },
      { heading: '4 结论', body: conclusion },
    ],
    references: [
      '虚构参考文献：万机 Agent 自动写作系统内部日志（未公开）。',
      '虚构参考文献：《论不解释也是一种解释》（方法论随笔）。',
      '虚构参考文献：《伪严肃研究的撰写规范》（本系统自行拟定）。',
    ],
  })
}

function validateSections(raw: unknown): PaperSection[] | null {
  if (!Array.isArray(raw)) return null
  const out: PaperSection[] = []
  for (const s of raw) {
    if (!s || typeof s !== 'object') return null
    const item = s as { heading?: unknown; body?: unknown }
    const heading = typeof item.heading === 'string' ? item.heading : ''
    const body = typeof item.body === 'string' ? item.body : ''
    if (heading.length > 120 || body.length > 3000) return null
    out.push({ heading, body })
  }
  return out
}

function validateKeywords(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null
  const out: string[] = []
  for (const k of raw) {
    if (typeof k !== 'string' || k.length > 30) return null
    out.push(k)
  }
  return out.length <= 6 ? out : null
}

function validateReferences(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null
  const out: string[] = []
  for (const r of raw) {
    if (typeof r !== 'string' || r.length > 300) return null
    out.push(r)
  }
  return out.length <= 10 ? out : null
}

function parsePaperJson(text: string): Paper | null {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    const raw = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>
    if (!raw || typeof raw.title !== 'string' || raw.title.length > 200) return null
    const abstract = typeof raw.abstract === 'string' ? raw.abstract : ''
    if (abstract.length > 1000) return null
    const sections = validateSections(raw.sections)
    const keywords = validateKeywords(raw.keywords)
    const references = validateReferences(raw.references)
    if (!sections || !keywords || !references) return null
    return makePaper('fictional', {
      id: `gen-${Date.now()}`,
      title: raw.title,
      authors: typeof raw.authors === 'string' ? raw.authors : '万机 Agent 自动写作协作体',
      keywords,
      abstract,
      sections,
      references,
    })
  } catch {
    return null
  }
}

/** 随机伪严肃论文（LLM 生成 + 模板兜底）。 */
export async function generatePaperAsync(): Promise<Paper> {
  try {
    const messages: ChatMessage[] = [
      { role: 'system', content: '你是伪严肃科研论文写手，擅长用一本正经的学术腔写幽默、自嘲但结构完整的论文。只输出 JSON。' },
      { role: 'user', content: `请创作一篇伪严肃科研论文，主题围绕 A 股、多智能体辩论或投资决策，带幽默与自嘲，但整体格式像一篇正经论文。只输出一个 JSON 对象，不要任何额外文字或代码块标记，结构如下：
{"title":"论文标题","authors":"作者","keywords":["关键词1","关键词2","关键词3","关键词4"],"abstract":"摘要","sections":[{"heading":"1 引言","body":"正文"},{"heading":"2 方法","body":"正文"},{"heading":"3 结果","body":"正文"},{"heading":"4 结论","body":"正文"}],"references":["参考文献1","参考文献2","参考文献3"]}` },
    ]
    const text = await callChat(messages)
    const parsed = parsePaperJson(text)
    if (parsed) return parsed
    throw new Error('模型返回内容无法解析为论文')
  } catch (error) {
    if (isRechargeFailure(error)) throw error
    return generatePaper()
  }
}

const realRunPrompt = (records: RunRecord[]) => `以下是万机 Agent 对同一标的多次运行的真实记录（JSON）。请据此撰写一篇科研论文，必须遵守：
1. “结果”章节只能引用下面记录中真实出现的数字，不得编造任何数据、实验次数或统计量。
2. 若某项指标记录中缺失，写“记录缺失”，不得补造。
3. 整体保持学术腔与幽默自嘲并存，但所有数据结论必须可追溯到给定记录。
4. 只输出一个 JSON 对象，不要任何额外文字或代码块标记，结构如下：
{"title":"论文标题","authors":"作者","keywords":["关键词1","关键词2","关键词3","关键词4"],"abstract":"摘要","sections":[{"heading":"1 引言","body":"正文"},{"heading":"2 方法","body":"正文"},{"heading":"3 结果","body":"正文"},{"heading":"4 结论","body":"正文"}],"references":["参考文献1","参考文献2","参考文献3"]}

真实运行记录（JSON）：
${JSON.stringify(
  records.map((r) => ({
    id: r.id,
    stockId: r.stockId,
    stockName: r.stockName,
    rating: r.rating.level,
    confidence: r.rating.confidence,
    source: r.rating.source,
    guardrails: r.rating.guardrails.map((g) => g.id),
    totalCalls: r.totalCalls,
    durationMs: r.durationMs,
  })),
  null,
  2,
)}`

/** 基于真实运行记录生成论文（结果章节只引用给定数字）。 */
export async function generatePaperFromRuns(records: RunRecord[]): Promise<Paper> {
  if (records.length === 0) throw new Error('暂无真实运行记录')
  try {
    const messages: ChatMessage[] = [
      { role: 'system', content: '你是严谨的科研论文写手。只依据用户提供的真实记录撰写，不得编造任何数据。只输出 JSON。' },
      { role: 'user', content: realRunPrompt(records) },
    ]
    const text = await callChat(messages)
    const parsed = parsePaperJson(text)
    if (!parsed) throw new Error('模型返回内容无法解析为论文')
    return makePaper('real', {
      id: `real-${Date.now()}`,
      title: parsed.title,
      authors: parsed.authors,
      keywords: parsed.keywords,
      abstract: parsed.abstract,
      sections: parsed.sections,
      references: parsed.references,
    })
  } catch (error) {
    if (isRechargeFailure(error)) throw error
    throw error
  }
}
