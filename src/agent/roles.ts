import type { ChatMessage, HoldingPosition, Stock } from '../types'
import type { StepId, StepPhase } from './types'

export interface UpstreamMessage {
  id: StepId
  role: string
  text: string
}

export interface Role {
  id: StepId
  role: string
  phase: StepPhase
  reads: StepId[]
  buildPrompt: (stock: Stock, brief: string, upstream: UpstreamMessage[], holding?: HoldingPosition) => string
}

/** 精简高密度投委会核心 5 角色（比传统 12 步省 ~58% Token，零废话） */
export const COMMITTEE_ROLE_COUNT = 5
export const ROLE_COUNT = 10

export const systemPrompt: ChatMessage = {
  role: 'system',
  content:
    '你是「辩论 Agent」私人投资委员会成员。风格锐利、克制、重证据，像真实华尔街/公募投委会内部交锋：严禁官话套话，每条观点必须挂钩真实数字、价位或用户的真实成本/仓位。直接输出内容，不要重复角色名。',
}

function withUpstream(brief: string, upstream: UpstreamMessage[], intro = '以下是前序委员发言，请针对性交锋：'): string {
  const block = upstream.length
    ? `\n\n${intro}\n${upstream.map((u) => `【${u.role}】${u.text}`).join('\n')}`
    : ''
  return `${brief}${block}`
}

export const roles: Role[] = [
  // ================= V2.0 高密度 5 步异构投委会（默认模式） =================
  {
    id: 'committee:bull',
    role: '多头进攻手',
    phase: 'debate',
    reads: [],
    buildPrompt: (s, brief, _u, holding) =>
      holding?.intent === 'research'
        ? `${brief}\n\n你是「多头进攻手」（买方进攻派）。用户当前为空仓调研提问「${holding.userQuery || holding.dilemma}」。请针对 ${s.name} 输出 3 条极高密度看多/配置理由（必须引用至少 2 个上方真实指标、PE估值、T+5/T+20时序胜率或核心催化剂），最后用 1 句话点出「如果现在一直观望不建仓/不定投的最大踏空代价」。控制在 130 字内，用序号 1/2/3 列出。`
        : `${brief}\n\n你是「多头进攻手」（买方进攻派）。请针对 ${s.name} 输出 3 条极高密度看多证据（必须引用至少 2 个上方真实指标/支撑位/T+5或T+20时序胜率/催化剂数字），最后用 1 句话点出「如果现在踏空或割在地板的代价」。总字数控制在 120 字内，用序号 1/2/3 列出。`,
  },
  {
    id: 'committee:bear',
    role: '空头拆台手',
    phase: 'debate',
    reads: [],
    buildPrompt: (s, brief, _u, holding) =>
      holding?.intent === 'research'
        ? `${brief}\n\n你是「空头拆台手」（做空质疑派）。用户想了解「${holding.userQuery || holding.dilemma}」，请专挑 ${s.name} 的死穴，输出 3 条硬核劝退/风险证据（必须引用至少 2 个上方波动率/最大回撤/PE历史分位/拥挤度/压力位），最后用 1 句话点出「现在盲目上车最容易踩的坑」。控制在 130 字内，用序号 1/2/3 列出。`
        : `${brief}\n\n你是「空头拆台手」（做空质疑派）。请专挑 ${s.name} 的死穴，输出 3 条硬核看空证据（必须引用至少 2 个上方真实波动率/最大回撤/压力位/PE估值/用户浮亏或超配风险），最后用 1 句话点出「多头最容易忽略的崩塌陷阱」。总字数控制在 120 字内，用序号 1/2/3 列出。`,
  },
  {
    id: 'committee:clash',
    role: '核心分歧质询',
    phase: 'debate',
    reads: ['committee:bull', 'committee:bear'],
    buildPrompt: (_s, brief, upstream, holding) =>
      holding?.intent === 'research'
        ? `${withUpstream(brief, upstream, '多空双方已亮出底牌：')}\n\n你是「投委会交叉质询官」。不要和稀泥！针对用户提问「${holding.userQuery || holding.dilemma}」完成 2 件事：\n1. 一句话提炼多空最不可调和的「唯一核心分歧假设」；\n2. 结合上方 T+5/T+20 时序回测，直接判定现在是该「定投/分批建仓」还是「继续空仓等回调」，点出哪一方存在盲区。控制在 120 字内。`
        : `${withUpstream(brief, upstream, '多空双方已亮出底牌：')}\n\n你是「投委会交叉质询官」。不要和稀泥！请完成 2 件事：\n1. 一句话提炼多空最不可调和的「唯一核心分歧假设」；\n2. 结合上方 T+5/T+20 时序回测与用户当前真实成本/纠结，直接判定哪一方逻辑当前更站得住脚、哪一方的论证存在盲区。控制在 110 字内。`,
  },
  {
    id: 'committee:risk',
    role: '首席风控官',
    phase: 'risk',
    reads: ['committee:bull', 'committee:bear', 'committee:clash'],
    buildPrompt: (s, brief, upstream, holding) =>
      holding?.intent === 'research'
        ? `${withUpstream(brief, upstream, '投委会交锋记录：')}\n\n你是「首席风控官」（一票否决权）。用户当前为空仓调研「${s.name}」（提问：${holding.userQuery || holding.dilemma}），请直接给出：\n1. 首次建仓/定投的「最大安全仓位上限 %」与「分批介入/止损参考价位」；\n2. 说明什么估值或回撤信号下严禁一把梭哈追高；\n最后单独一行必须严格按格式输出：立场：支持|中立|反对（三选一，若当前明显过热追高风险极大请果断选“反对”）。总字数 120 字内。`
        : `${withUpstream(brief, upstream, '投委会交锋记录：')}\n\n你是「首席风控官」（一票否决权）。请直接审视用户真实仓位（${holding ? `实持 ${holding.positionPct}%，成本 ${holding.costPrice}，容忍回撤 -${holding.maxDrawdownTolPct}%` : '标准风控视角'}）与 ${s.name} 波动率：\n1. 给出明确「安全仓位上限 %」与「硬止损价位」；\n2. 说明若触发仓位超配或击穿止损必须执行什么纪律动作；\n最后单独一行必须严格按格式输出：立场：支持|中立|反对（三选一，若风险过高或明显超配/击穿止损请果断选“反对”）。总字数 110 字内。`,
  },

  // ================= 兼容模式：专题辩论 & 传统 12 步 =================
  {
    id: 'analyst:fundamental',
    role: '基本面分析师',
    phase: 'analyst',
    reads: [],
    buildPrompt: (s, brief) => `${brief}\n\n你是基本面分析师。结合${s.name}（${s.focus}）的基本面，用一两句给出判断，直接输出观点。`,
  },
  {
    id: 'analyst:sentiment',
    role: '情绪分析师',
    phase: 'analyst',
    reads: [],
    buildPrompt: (s, brief) => `${brief}\n\n你是情绪分析师。结合${s.name}的短期资金与情绪面，用一两句给出判断，直接输出观点。`,
  },
  {
    id: 'analyst:news',
    role: '新闻分析师',
    phase: 'analyst',
    reads: [],
    buildPrompt: (s, brief) => `${brief}\n\n你是新闻分析师。围绕${s.name}的事件与催化剂，用一两句给出判断，直接输出观点。`,
  },
  {
    id: 'analyst:technical',
    role: '技术分析师',
    phase: 'analyst',
    reads: [],
    buildPrompt: (_s, brief) =>
      `${brief}\n\n你是技术分析师。必须引用至少 2 个量化指标数值（MA5/MA20/动量/波动率/回撤/RSI），用一两句给出判断。`,
  },
  {
    id: 'debate:bull',
    role: '看多研究员',
    phase: 'debate',
    reads: ['analyst:fundamental', 'analyst:sentiment', 'analyst:news', 'analyst:technical'],
    buildPrompt: (s, brief, upstream) =>
      `${withUpstream(brief, upstream)}\n\n你是看多研究员。为${s.name}给出看多理由，一两句，直接输出观点。`,
  },
  {
    id: 'debate:bear',
    role: '看空研究员',
    phase: 'debate',
    reads: ['analyst:fundamental', 'analyst:sentiment', 'analyst:news', 'analyst:technical', 'debate:bull'],
    buildPrompt: (s, brief, upstream) =>
      `${withUpstream(brief, upstream)}\n\n你是看空研究员。针对看多研究员观点给出看空理由，一两句并明确回应对方。`,
  },
  {
    id: 'debate:bull:r2',
    role: '看多研究员',
    phase: 'debate',
    reads: ['analyst:fundamental', 'analyst:sentiment', 'analyst:news', 'analyst:technical', 'debate:bull', 'debate:bear'],
    buildPrompt: (_s, brief, upstream) =>
      `${withUpstream(brief, upstream)}\n\n你是看多研究员，进入第二轮反驳，补强看多逻辑，一两句。`,
  },
  {
    id: 'debate:bear:r2',
    role: '看空研究员',
    phase: 'debate',
    reads: ['analyst:fundamental', 'analyst:sentiment', 'analyst:news', 'analyst:technical', 'debate:bull', 'debate:bear', 'debate:bull:r2'],
    buildPrompt: (_s, brief, upstream) =>
      `${withUpstream(brief, upstream)}\n\n你是看空研究员，进入第二轮反驳，回应看多二轮论点，一两句。`,
  },
  {
    id: 'risk:aggressive',
    role: '激进风控',
    phase: 'risk',
    reads: ['debate:bull', 'debate:bear', 'debate:bull:r2', 'debate:bear:r2'],
    buildPrompt: (s, brief, upstream) =>
      `${withUpstream(brief, upstream)}\n\n你是激进风控。针对${s.name}给出偏激进应对，一两句。最后单独一行写：立场：支持|中立|反对`,
  },
  {
    id: 'risk:conservative',
    role: '保守风控',
    phase: 'risk',
    reads: ['debate:bull', 'debate:bear', 'debate:bull:r2', 'debate:bear:r2'],
    buildPrompt: (s, brief, upstream) =>
      `${withUpstream(brief, upstream)}\n\n你是保守风控。针对${s.name}给出偏保守应对，一两句。最后单独一行写：立场：支持|中立|反对`,
  },
  {
    id: 'risk:neutral',
    role: '中性风控',
    phase: 'risk',
    reads: ['debate:bull', 'debate:bear', 'debate:bull:r2', 'debate:bear:r2'],
    buildPrompt: (s, brief, upstream) =>
      `${withUpstream(brief, upstream)}\n\n你是中性风控。针对${s.name}给出中性应对，一两句。最后单独一行写：立场：支持|中立|反对`,
  },
]

export function buildManagerMessages(
  stock: Stock,
  brief: string,
  upstream: UpstreamMessage[],
  topic?: { title: string; closingNote?: string },
): ChatMessage[] {
  const opinions = upstream.map((u) => `【${u.role}】${u.text}`).join('\n')
  if (topic) {
    return [
      systemPrompt,
      {
        role: 'user',
        content:
          `${brief}\n\n以下是多智能体辩论各方观点：\n${opinions}\n\n` +
          `【议题边界】${topic.closingNote ?? '本议题为机制讨论，评级仅适用于议题立场，不构成个股买卖指令。'}\n` +
          '请综合以上观点，只输出一个 JSON 对象，不要任何额外文字或代码块标记：\n' +
          '{"rating":"买入|增持|持有|减持|卖出","confidence":0-100,"bullScore":0-100,"summary":"一句话结论","risks":["风险1","风险2"],"invalidation":"什么情况下该判断失效"}',
      },
    ]
  }

  return [
    systemPrompt,
    {
      role: 'user',
      content:
        `${brief}\n\n以下是投委会辩论与风控审理记录：\n${opinions}\n\n` +
        `你是「投委会主席」。请直接拍板，输出面向「明日开盘前可直接照做」的结构化决策，**只输出一个合法 JSON 对象**，禁止任何额外文字或 markdown 代码块：\n` +
        `{\n` +
        `  "rating": "买入|增持|持有|减持|卖出",\n` +
        `  "confidence": 0-100,\n` +
        `  "bullScore": 0-100,\n` +
        `  "summary": "一句话直击用户纠结的核心决策",\n` +
        `  "actionPlan": {\n` +
        `    "headline": "明日开盘动作（15字内，如：反抽93元附近先减仓10%）",\n` +
        `    "entryZone": "合理介入/加仓区间",\n` +
        `    "stopLossPrice": "明确硬止损价位",\n` +
        `    "takeProfitPrice": "分批止盈目标价",\n` +
        `    "maxPositionPct": 25\n` +
        `  },\n` +
        `  "scenarios": {\n` +
        `    "horizon": "未来 T+5 / T+20 情景推演",\n` +
        `    "bull": {"prob": 30, "targetPrice": "乐观目标价", "trigger": "触发条件"},\n` +
        `    "base": {"prob": 45, "targetPrice": "基准震荡区间", "trigger": "触发条件"},\n` +
        `    "bear": {"prob": 25, "targetPrice": "破位下探价", "trigger": "触发条件"}\n` +
        `  },\n` +
        `  "risks": ["硬核风险1", "硬核风险2"],\n` +
        `  "invalidation": "什么具体价位或事件出现时本结论立即作废"\n` +
        `}`,
    },
  ]
}

export function maxTokensFor(id: StepId): number {
  switch (id) {
    case 'committee:bull':
    case 'committee:bear':
      return 210
    case 'committee:clash':
    case 'committee:risk':
      return 190
    case 'manager':
      return 480
    case 'analyst:fundamental':
    case 'analyst:sentiment':
    case 'analyst:news':
    case 'analyst:technical':
    case 'risk:aggressive':
    case 'risk:conservative':
    case 'risk:neutral':
      return 150
    default:
      return 180
  }
}
