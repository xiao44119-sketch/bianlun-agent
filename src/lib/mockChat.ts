import type { ChatMessage, HoldingPosition, Stock } from '../types'
import { computeHoldingMetrics, computeIndicators } from '../agent/indicators'
import type { ChatFn } from '../agent/types'

const MOCK_TOPIC_MANAGER_JSON =
  '{"rating":"持有","confidence":70,"bullScore":52,"summary":"长钱入市改变的是定价方式而非短期点位；对个人可迁移的是期限匹配与风控纪律，而非盲目跟买。","risks":["考核周期短化可能使长钱短化","标题情绪往往领先真实资金流入"],"invalidation":"若后续披露显示权益比例未实质提升或考核周期缩短，本结论积极面失效。"}'

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

function getPromptText(messages: ChatMessage[]): string {
  const last = messages[messages.length - 1]?.content
  if (typeof last === 'string') return last
  if (Array.isArray(last)) {
    return last
      .map((p) => (p.type === 'text' ? p.text : ''))
      .join('\n')
  }
  return ''
}

/**
 * 高拟真本地/预览模式模拟引擎：
 * 基于用户真实输入的价格、成本价、仓位、止损线与 0-Token 量化回测结果生成逼真的多空交锋与结构化行动卡，
 * 既不消耗 Token，又能完整验收 5 步异构投委会、风控强刹与拔河条交互。
 */
export function makeMockChat(stock?: Stock, holding?: HoldingPosition): ChatFn {
  return async (messages: ChatMessage[], opts) => {
    const prompt = getPromptText(messages)
    const isManager = prompt.includes('只输出一个合法 JSON 对象') || prompt.includes('只输出一个 JSON 对象')
    const isTopic = prompt.includes('议题立场')

    const ind = stock ? computeIndicators(stock.series) : null
    const hm = stock && holding && ind ? computeHoldingMetrics(holding, ind) : null

    const sName = stock?.name ?? '目标标的'
    const price = stock?.price ?? 91.8
    const support = ind?.supportLevel ?? Number((price * 0.94).toFixed(2))
    const resist = ind?.resistanceLevel ?? Number((price * 1.06).toFixed(2))
    const vol = ind?.volatility ?? 34.2
    const dd = ind?.maxDrawdown ?? 11.4
    const kelly = ind?.kellyCapPct ?? 22
    const win5 = ind?.temporalAnalog.winRate5d ?? 58
    const med20 = ind?.temporalAnalog.medianRet20d ?? 4.6
    const stopPrice = hm?.stopLossPrice ?? Number((price * 0.92).toFixed(2))
    const pnl = hm?.unrealizedPnlPct ?? -3.2
    const posPct = holding?.positionPct ?? 30
    const isResearch = holding?.intent === 'research' || (holding ? holding.positionPct <= 0 : false)
    const userQ = (holding?.userQuery || holding?.dilemma || `了解 ${sName}`).slice(0, 48)
    const overAlloc = !isResearch && (hm?.overAllocated ?? posPct > kelly)
    const stopHit = !isResearch && (hm?.stopBreached ?? false)

    let full = ''

    if (isManager) {
      if (isTopic) {
        full = MOCK_TOPIC_MANAGER_JSON
      } else {
        const baseRating = isResearch
          ? (vol > 42 ? '持有' : '增持')
          : stopHit
            ? '减持'
            : overAlloc
              ? '增持'
              : (ind && ind.momentum20 > 3 ? '增持' : '持有')
        const bullScore = isResearch
          ? (vol > 42 ? 52 : 63)
          : stopHit
            ? 34
            : overAlloc
              ? 58
              : (ind && ind.momentum20 > 3 ? 64 : 52)
        const headline = isResearch
          ? `分批定投/回踩 ${support.toFixed(2)} 建底仓，总仓位封顶 ≤${kelly}%`
          : stopHit
            ? `已触止损线 ${stopPrice.toFixed(2)}，明日反抽先减仓至 ≤${Math.max(10, kelly - 5)}%`
            : overAlloc
              ? `反抽 ${resist.toFixed(2)} 附近分批降仓至 ≤${kelly}%，严守 ${stopPrice.toFixed(2)} 止损`
              : `持仓观察为主，回踩 ${support.toFixed(2)} 不破可小步试探，跌破 ${stopPrice.toFixed(2)} 果断止损`

        full = JSON.stringify({
          rating: baseRating,
          confidence: 74,
          bullScore,
          summary: isResearch
            ? `针对你想了解的「${userQ}」：${sName} 当前处于「${ind?.temporalAnalog.regimeLabel ?? '趋势观察'}」（T+20 同形态中位收益 ${med20 >= 0 ? '+' : ''}${med20}%），中长期配置逻辑清晰但切忌高位一次性重仓，建议用定投/分批回踩策略控仓 ≤${kelly}%。`
            : `${sName}当前处于「${ind?.temporalAnalog.regimeLabel ?? '震荡整理'}」，历史同形态 T+5 胜率 ${win5}%，但结合你 ${posPct}% 仓位与 ${pnl >= 0 ? '+' : ''}${pnl}% 浮盈亏，首要任务是先管住仓位边界与止损纪律，再博弈向上突破。`,
          actionPlan: {
            headline,
            entryZone: `${support.toFixed(2)} – ${(price * 0.99).toFixed(2)}`,
            stopLossPrice: `${stopPrice.toFixed(2)}`,
            takeProfitPrice: `${(resist * 1.03).toFixed(2)}`,
            maxPositionPct: kelly,
          },
          scenarios: {
            horizon: '未来 T+5 / T+20 情景推演',
            bull: {
              prob: Math.max(25, Math.min(50, Math.round(win5 * 0.65))),
              targetPrice: `${(resist * 1.05).toFixed(2)}`,
              trigger: `放量站稳压力位 ${resist.toFixed(2)} 且核心盈利预期继续上修`,
            },
            base: {
              prob: 45,
              targetPrice: `${support.toFixed(2)} – ${resist.toFixed(2)}`,
              trigger: `围绕 MA20 (${ind?.ma20.toFixed(2) ?? price.toFixed(2)}) 区间消化估值，最适合定投吸筹`,
            },
            bear: {
              prob: Math.max(15, 100 - 45 - Math.max(25, Math.min(50, Math.round(win5 * 0.65)))),
              targetPrice: `${(support * 0.93).toFixed(2)}`,
              trigger: `有效击穿 ${support.toFixed(2)} 支撑或宏观流动性收紧`,
            },
          },
          risks: [
            `年化波动率 ${vol}% 与最大回撤 ${dd}% 决定该标的易现阶段性急调`,
            isResearch
              ? `高分位估值区一次性重仓体验极差，必须拆分为 3–5 笔分批定投`
              : overAlloc
                ? `当前实持 ${posPct}% 超出凯利安全上限 ${kelly}%，一旦走弱回撤体感会被放大`
                : `上方 ${resist.toFixed(2)} 附近存在前高套牢筹码消化压力`,
          ],
          invalidation: `若收盘连续两日跌破 ${stopPrice.toFixed(2)} 或核心基本面催化证伪，则看多/定投节奏须立即降档。`,
        })
      }
    } else if (prompt.includes('你是「首席风控官」')) {
      const stance = isResearch ? (vol > 45 ? '反对' : '中立') : overAlloc || stopHit || vol > 40 ? '反对' : '中立'
      full = isResearch
        ? `1. 针对空仓调研「${sName}」，按年化波动率 ${vol}% 与回撤 ${dd}% 测算，首次建仓/定投单笔不宜超 ${Math.max(5, Math.round(kelly / 3))}%、总仓位硬顶 ≤${kelly}%，止损参考位 ${stopPrice.toFixed(2)}；\n2. 严禁在逼近 ${resist.toFixed(2)} 压力位时一把梭哈追高，仅允许按周定投或回踩 ${support.toFixed(2)} 分批布局。\n立场：${stance}`
        : `1. 依据年化波动率 ${vol}% 与最大回撤 ${dd}%，单票安全仓位上限严格锁定 ≤${kelly}%，硬止损价位定在 ${stopPrice.toFixed(2)}；\n2. ${stopHit ? '当前浮亏已击穿设定止损红线，严禁任何补仓摊平，必须逢反抽先执行减仓纪律' : overAlloc ? `你当前实持 ${posPct}% 已超配 ${posPct - kelly}%，禁止继续加仓，明日反弹至 ${resist.toFixed(2)} 附近需把仓位压回安全线内` : '仓位未超线，但不得在放量突破前追高加码'}。\n立场：${stance}`
    } else if (prompt.includes('你是「投委会交叉质询官」')) {
      full = isResearch
        ? `针对你问的「${userQ}」，唯一核心分歧在于：「当下是优质资产的常态估值溢价（越等越踏空），还是高拥挤度下的阶段见顶前夜？」\n结合 T+5 胜率 ${win5}% 与 T+20 中位收益 ${med20 >= 0 ? '+' : ''}${med20}%：多头的长期复利逻辑更强，但空头对追高回撤（-${dd}%）的警告完全成立——最优解不是二选一，而是「小仓先上车 + 回踩 ${support.toFixed(2)} 加大定投」。`
        : `唯一核心分歧在于：「${support.toFixed(2)} 支撑位究竟是缩量洗盘底，还是量能退潮前的中继平台？」\n结合你目前 ${posPct}% 仓位（${overAlloc ? '已高于凯利上限 ' + kelly + '%' : '仓位尚可控'}）与浮盈亏 ${pnl >= 0 ? '+' : ''}${pnl}%：多头的 T+5 胜率（${win5}%）在轻仓试错时成立，但空头对 ${vol}% 高波动下重仓回撤的警告更贴合你的真实账户痛点——当下优先级是「先降波动暴露，再谈向上赔率」。`
    } else if (prompt.includes('你是「空头拆台手」')) {
      full = isResearch
        ? `1. 估值与拥挤度警惕：${stock?.keyRisks[0] ?? '当前赔率偏薄、预期打满'}，PE(${stock?.peTtm ?? '高分位'}) 容错率极低；\n2. 波动杀伤不可小觑：年化波动率 ${vol}%、阶段回撤 ${dd}%，一旦逼近 ${resist.toFixed(2)} 遇阻极易急杀；\n3. 宏观逆风触发器：${stock?.keyRisks[1] ?? '利率与流动性边际收紧会立刻压缩估值'}。\n现在一把梭哈上车，最容易买在阶段情绪最高点扛一年回撤！`
        : `1. 波动与回撤杀伤大：年化波动率高达 ${vol}%、阶段最大回撤 ${dd}%，远非稳健底仓标的；\n2. 估值与筹码承压：${stock?.keyRisks[0] ?? '上方压力位套牢盘沉重'}，逼近 ${resist.toFixed(2)} 极易冲高回落；\n3. 账户脆弱性：你当前仓位 ${posPct}%、浮盈亏 ${pnl >= 0 ? '+' : ''}${pnl}%，一旦跌破 ${support.toFixed(2)} 就会直接触发止损踩踏。\n多头最大的盲区是拿历史胜率赌单次重仓，只要一次黑天鹅就能吃掉半年利润。`
    } else if (prompt.includes('你是「多头进攻手」')) {
      full = isResearch
        ? `1. 长期逻辑极硬：${stock?.catalysts[0] ?? '核心资产盈利与现金流质量领先'}；\n2. 时序形态偏多：当前参考位 ${price.toFixed(2)} 依托 20 日支撑 ${support.toFixed(2)}，历史同形态 T+5 胜率 ${win5}%、T+20 中位收益 ${med20 >= 0 ? '+' : ''}${med20}%；\n3. 组合配置价值：${stock?.catalysts[1] ?? '具备穿越周期的复利与流动性护城河'}。\n如果因为怕高一直空仓死等“完美底”，往往会错过整段主升浪！`
        : `1. 均线与形态占优：现价 ${price.toFixed(2)} 紧贴 20 日支撑 ${support.toFixed(2)}，历史同形态样本显示 T+5 上涨胜率达 ${win5}%、T+20 中位收益 ${med20 >= 0 ? '+' : ''}${med20}%；\n2. 基本面催化未证伪：${stock?.catalysts[0] ?? '主线逻辑仍具承接力'}；\n3. 赔率不对称：下方距强支撑仅 ${(((price - support) / price) * 100).toFixed(1)}%，而向上突破 ${resist.toFixed(2)} 空间更宽。\n此时盲目恐慌割在支撑区，极易卖在主升前的最后一洗。`
    } else {
      full = `针对 ${sName}（现价 ${price.toFixed(2)}），结合年化波动率 ${vol}% 与 20 日支撑 ${support.toFixed(2)}，建议以控仓与止损纪律优先。\n立场：中立`
    }

    // 轻量流式打字感（同时保持 vitest 单测秒过）
    const isTestEnv = import.meta.env?.MODE === 'test'
    if (isTestEnv || !opts?.onDelta) {
      opts?.onDelta?.(full)
    } else {
      const chunkSize = Math.max(8, Math.ceil(full.length / 10))
      for (let i = 0; i < full.length; i += chunkSize) {
        if (opts.signal?.aborted) break
        opts.onDelta(full.slice(i, i + chunkSize))
        await sleep(32)
      }
    }

    const estPrompt = Math.round(prompt.length * 0.72)
    const estComp = Math.round(full.length * 0.85)
    return {
      text: full,
      usage: { promptTokens: estPrompt, completionTokens: estComp, totalTokens: estPrompt + estComp },
    }
  }
}
