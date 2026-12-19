export type ChatRole = 'system' | 'user' | 'assistant'

export type ChatContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }

export interface ChatMessage {
  role: ChatRole
  content: string | ChatContentPart[]
}

export interface Stock {
  code: string
  name: string
  market: 'A股' | '港股' | '美股' | '指数' | '商品'
  sector: string
  price: number
  changePercent: number
  high: number
  low: number
  turnover: string
  peTtm: string
  focus: string
  /** 近期关键基本面/事件催化剂（真实结构化摘要，避免模型空编） */
  catalysts: string[]
  /** 近期主要风险因子 */
  keyRisks: string[]
  /** 近 45 个交易日收盘价历史快照（非正弦波合成） */
  series: number[]
  /** 数据来源标签 */
  dataSource: 'live-quote' | 'historical-snapshot' | 'custom-input' | 'research-query'
  snapshotDate: string
  /** 兼容旧字段：历史快照非实时盘口 */
  isDemo: boolean
}

export interface HoldingPosition {
  code: string
  name: string
  currentPrice: number
  costPrice: number
  /** 用户当前该标的占总仓位比例 (0-100；空仓调研模式可为 0) */
  positionPct: number
  /** 用户可承受的最大单票止损回撤 (%) */
  maxDrawdownTolPct: number
  /** 用户当前最纠结的问题 / 自由提问内容 */
  dilemma: string
  /** 诉求模式：holding=已有持仓诊断，research=空仓自由了解/调研开辩 */
  intent?: 'holding' | 'research'
  /** 用户在「一句话自由提问区」输入的原话 */
  userQuery?: string
  /** 可选：用户粘贴的真实新闻、公告或财报段落 */
  customNews?: string
  /** 可选：用户上传的持仓截图 DataURL */
  screenshotDataUrl?: string
}

export interface PaperSection {
  heading: string
  body: string
}

export interface Paper {
  id: string
  title: string
  authors: string
  keywords: string[]
  abstract: string
  sections: PaperSection[]
  references: string[]
  source: 'real' | 'fictional'
}
