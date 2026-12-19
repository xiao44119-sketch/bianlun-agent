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
          ? `🎯 分批定投 / 回踩 ${support.toFixed(2)} 建底仓，总仓位封顶 ≤${kelly}%`
          : stopHit
            ? `🛑 已触止损线 ${stopPrice.toFixed(2)}，明日反抽先减仓至 ≤${Math.max(10, kelly - 5)}%`
            : overAlloc
              ? `⚖️ 反抽 ${resist.toFixed(2)} 附近分批降仓至 ≤${kelly}%，严守 ${stopPrice.toFixed(2)} 止损`
              : `🧭 持仓观察为主，回踩 ${support.toFixed(2)} 不破可小步试探，跌破 ${stopPrice.toFixed(2)} 果断止损`

        full = JSON.stringify({
          rating: baseRating,
          confidence: 74,
          bullScore,
          summary: isResearch
            ? `⚖️ 针对你想了解的「${userQ}」：${sName} 当前处于「${ind?.temporalAnalog.regimeLabel ?? '趋势观察'}」（T+20 同形态中位收益 ${med20 >= 0 ? '+' : ''}${med20}%），中长期复利逻辑硬但切忌高位一把梭哈，建议用定投/回踩分批把仓位稳锁在 ≤${kelly}%！(•̀ω•́)✧`
            : `⚖️ ${sName} 当前处于「${ind?.temporalAnalog.regimeLabel ?? '震荡整理'}」，同形态 T+5 胜率 ${win5}%；结合你 ${posPct}% 仓位与 ${pnl >= 0 ? '+' : ''}${pnl}% 浮盈亏，首要纪律是先管住仓位边界与止损线，再博弈向上突破！(￣^￣)ゞ`,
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
            `⚠️ 年化波动率 ${vol}% 与最大回撤 ${dd}% 决定该标的易现阶段性急调`,
            isResearch
              ? `🧊 高分位估值区一次性重仓体验极差，必须拆分为 3–5 笔分批定投`
              : overAlloc
                ? `🚨 当前实持 ${posPct}% 超出凯利安全上限 ${kelly}%，一旦走弱回撤体感会被成倍放大`
                : `🧱 上方 ${resist.toFixed(2)} 附近存在前高套牢筹码消化压力`,
          ],
          invalidation: `若收盘连续两日跌破 ${stopPrice.toFixed(2)} 或核心基本面催化证伪，则看多/定投节奏须立即降档。`,
        })
      }
    } else if (prompt.includes('你是「首席风控官」')) {
      const stance = isResearch ? (vol > 45 ? '反对' : '中立') : overAlloc || stopHit || vol > 40 ? '反对' : '中立'
      const kaomoji = stance === '反对' ? '(ノಠ益ಠ)ノ' : '(￣^￣)ゞ'
      full = isResearch
        ? `🛡️ 仓位红线：按 ${sName} 年化波动率 ${vol}% 与最大回撤 ${dd}% 测算，首次建仓/定投单笔上限 ≤${Math.max(5, Math.round(kelly / 3))}%、总仓位硬顶 ≤${kelly}%，参考风控位 ${stopPrice.toFixed(2)}。\n🚨 纪律铁令：严禁在逼近 ${resist.toFixed(2)} 压力位时热血梭哈追高，只批准按周定投或回踩 ${support.toFixed(2)} 分批布局！${kaomoji}\n立场：${stance}`
        : `🛡️ 仓位红线：依据年化波动率 ${vol}% 与最大回撤 ${dd}%，单票安全仓位死锁 ≤${kelly}%，硬止损红线定在 ${stopPrice.toFixed(2)}。\n🚨 纪律铁令：${stopHit ? `当前浮亏已击穿止损线，严禁任何补仓摊平，明日逢反抽必须先砍仓止血！${kaomoji}` : overAlloc ? `你实持 ${posPct}% 已超配 ${posPct - kelly}%，本席直接红章叫停加仓——反弹至 ${resist.toFixed(2)} 附近先把仓位压回安全线！${kaomoji}` : `仓位尚在安全线内，但放量突破前绝不准情绪化追高加码！${kaomoji}`}\n立场：${stance}`
    } else if (prompt.includes('你是「投委会交叉质询官」')) {
      full = isResearch
        ? `⚡ 唯一死结：围绕「${userQ}」，当下究竟是顶级资产的常态估值溢价（越等越踏空），还是高拥挤度下的阶段见顶前夜？\n🎯 裁判拆局：看数据不靠猜——T+5 同形态胜率 ${win5}%、T+20 中位收益 ${med20 >= 0 ? '+' : ''}${med20}%，多头长期复利逻辑更硬，但空头对 -${dd}% 急撤的警告同样致命！破局不是二选一，而是「底仓先上车 + 回踩 ${support.toFixed(2)} 加大定投」稳吃赔率 (๑•̀ㅂ•́)و✧`
        : `⚡ 唯一死结：「${support.toFixed(2)} 支撑位」到底是缩量洗盘黄金坑，还是量能退潮前的中继下跌平台？\n🎯 裁判拆局：结合你 ${posPct}% 仓位（${overAlloc ? '已超凯利上限 ' + kelly + '%' : '仓位尚可控'}）与 ${pnl >= 0 ? '+' : ''}${pnl}% 浮盈亏——多头的 T+5 胜率（${win5}%）只在轻仓时好使，空头对 ${vol}% 高波动重仓回撤的警告更戳中账户痛点：先降波动暴露，再博向上弹性！(๑•̀ㅂ•́)و✧`
    } else if (prompt.includes('你是「空头拆台手」')) {
      full = isResearch
        ? `🔪 1. 估值与拥挤度偏满：${stock?.keyRisks[0] ?? '当前赔率偏薄、乐观预期打得太满'}，PE(${stock?.peTtm ?? '高分位'}) 几乎不给容错空间；\n📉 2. 波动杀伤别装没看见：年化波动率 ${vol}%、阶段回撤 ${dd}%，一旦撞到 ${resist.toFixed(2)} 压力位极易翻脸急杀；\n⚠️ 3. 宏观逆风暗雷：${stock?.keyRisks[1] ?? '利率与流动性边际收紧会瞬间杀估值'}。\n🧊 泼盆冷水：现在热血一把梭哈上车，最容易精准站岗扛一整年回撤 (¬_¬)`
        : `🔪 1. 波动回撤太凶残：年化波动率高达 ${vol}%、阶段最大回撤 ${dd}%，真不是能闭眼躺赢的稳健底仓；\n📉 2. 筹码与压力位顶头：${stock?.keyRisks[0] ?? '上方压力位套牢盘沉重'}，逼近 ${resist.toFixed(2)} 动不动就冲高回落；\n⚠️ 3. 账户脆弱点暴露：你实持 ${posPct}%、浮盈亏 ${pnl >= 0 ? '+' : ''}${pnl}%，一旦失守 ${support.toFixed(2)} 极易触发止损踩踏。\n🧊 泼盆冷水：多头最大的盲区是拿历史胜率赌单次重仓，一次黑天鹅就能吃掉半年利润 (¬_¬)`
    } else if (prompt.includes('你是「多头进攻手」')) {
      full = isResearch
        ? `🔥 1. 核心逻辑够硬核：${stock?.catalysts[0] ?? '核心资产盈利与现金流质量领跑全场'}；\n📈 2. 时序形态站我这边：参考位 ${price.toFixed(2)} 依托 20 日支撑 ${support.toFixed(2)}，历史同形态 T+5 胜率 ${win5}%、T+20 中位收益 ${med20 >= 0 ? '+' : ''}${med20}%；\n⚡ 3. 长期配置压舱石：${stock?.catalysts[1] ?? '具备穿越周期的复利与流动性护城河'}。\n💬 踏空警告：天天怕高空仓等“完美地板价”，大概率目送整段主升浪扬长而去！(•̀ᴗ•́)و`
        : `🔥 1. 均线与胜率占优：现价 ${price.toFixed(2)} 紧贴 20 日支撑 ${support.toFixed(2)}，历史同形态样本 T+5 上涨胜率达 ${win5}%、T+20 中位收益 ${med20 >= 0 ? '+' : ''}${med20}%；\n📈 2. 主线催化没证伪：${stock?.catalysts[0] ?? '基本面主线逻辑仍具资金承接力'}；\n⚡ 3. 盈亏比相当划算：下方距强支撑仅 ${(((price - support) / price) * 100).toFixed(1)}%，向上突破 ${resist.toFixed(2)} 空间明显更宽。\n💬 别割在地板：这时候被震慌割在支撑区，最容易精准卖在主升前最后一洗！(•̀ᴗ•́)و`
    } else {
      full = `🛡️ 针对 ${sName}（现价 ${price.toFixed(2)}），结合年化波动率 ${vol}% 与 20 日支撑 ${support.toFixed(2)}，先守仓位与止损纪律！(￣^￣)ゞ\n立场：中立`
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
