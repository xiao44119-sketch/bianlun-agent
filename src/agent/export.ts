import type { RunRecord } from './types'

/**
 * RunRecord 导出（盘前情景交接包：支持 Markdown / JSON 直接投喂个人 Agent，及一键生成决策卡 PNG）。
 */
export function runRecordToMarkdown(record: RunRecord): string {
  const { indicators, rating, holding, holdingMetrics } = record
  const guardrails = rating.guardrails.length
    ? rating.guardrails.map((g) => `- [${g.severity?.toUpperCase() ?? 'INFO'}] ${g.id}：${g.reason}`).join('\n')
    : '- 无触发（仓位与波动率处于安全区间）'
  const risks = rating.risks.length ? rating.risks.map((r) => `- ${r}`).join('\n') : '- （无）'

  const lines = [
    record.topic ? `# ${record.topic} · 专题辩论结论` : `# ${record.stockName}（${record.stockId}）私人投委会决策卡`,
    '',
    `> 生成时间：${new Date(record.startedAt).toLocaleString('zh-CN')}｜运行 ID：${record.id}｜模式：${record.mode === 'committee5' ? '5步高密度投委会（减少重复上下文）' : record.mode}｜数据口径：${record.dataLabel ?? '见标的档案'}`,
    '> 免责声明：量化回测与多智能体辩论观点仅作决策辅助，不构成投资建议。',
    '',
    '## 1. 标的与个人持仓档案',
    '',
    `- 标的：${record.stockName}（${record.stockId}）`,
    record.dataLabel ? `- 数据口径：${record.dataLabel}` : '',
  ]

  if (holding && holdingMetrics) {
    lines.push(
      `- 现价 / 成本：${holding.currentPrice.toFixed(2)} / ${holding.costPrice.toFixed(2)}（浮盈亏 ${holdingMetrics.unrealizedPnlPct >= 0 ? '+' : ''}${holdingMetrics.unrealizedPnlPct}%）`,
      `- 实持仓位 / 凯利安全上限：${holding.positionPct}% / ${indicators.kellyCapPct}%（${holdingMetrics.overAllocated ? '已超配' : '合规'}）`,
      `- 个人止损线：${holdingMetrics.stopLossPrice.toFixed(2)}（容忍 -${holding.maxDrawdownTolPct}%，距止损 ${holdingMetrics.distanceToStopPct >= 0 ? '+' : ''}${holdingMetrics.distanceToStopPct}%）`,
      `- 核心纠结：${holding.dilemma}`,
    )
  }

  lines.push(
    '',
    '## 2. 0-Token 量化与时序形态回测',
    '',
    `- MA5 / MA20：${indicators.ma5} / ${indicators.ma20}｜20日动量：${indicators.momentum20}%｜RSI14：${indicators.rsi14}`,
    `- 年化波动率：${indicators.volatility}%｜最大回撤：${indicators.maxDrawdown}%｜支撑 / 压力：${indicators.supportLevel} / ${indicators.resistanceLevel}`,
    `- 历史同形态（${indicators.temporalAnalog.regimeLabel}，${indicators.temporalAnalog.sampleCount} 样本）：T+5 胜率 ${indicators.temporalAnalog.winRate5d}%（中位 ${indicators.temporalAnalog.medianRet5d}%）｜T+20 胜率 ${indicators.temporalAnalog.winRate20d}%（中位 ${indicators.temporalAnalog.medianRet20d}%）`,
    '',
    '## 3. 投委会终审与盘前情景计划',
    '',
    `- 最终评级：**${rating.level}**（置信度 ${rating.confidence}%｜多空拔河指数 ${rating.bullScore}/100）`,
    `- 结论摘要：${rating.summary}`,
  )

  if (rating.actionPlan) {
    lines.push(
      `- 明日动作：**${rating.actionPlan.headline}**`,
      `- 合理区间：${rating.actionPlan.entryZone}｜硬止损价：${rating.actionPlan.stopLossPrice}｜分批止盈：${rating.actionPlan.takeProfitPrice}｜仓位上限：≤${rating.actionPlan.maxPositionPct}%`,
    )
  }

  if (rating.scenarios) {
    const sc = rating.scenarios
    lines.push(
      '',
      `## 4. ${sc.horizon}`,
      '',
      `- 乐观情景（${sc.bull.prob}%）：目标 ${sc.bull.targetPrice}｜触发：${sc.bull.trigger}`,
      `- 基准情景（${sc.base.prob}%）：区间 ${sc.base.targetPrice}｜触发：${sc.base.trigger}`,
      `- 破位情景（${sc.bear.prob}%）：下探 ${sc.bear.targetPrice}｜触发：${sc.bear.trigger}`,
    )
  }

  lines.push(
    '',
    '## 5. 硬风控护栏命中与失效条件',
    '',
    guardrails,
    '',
    `- 失效条件：${rating.invalidation ?? '（未提供）'}`,
    '',
    '### 主要风险',
    risks,
    '',
    '## 6. Token 效率审计',
    '',
    `- 模型调用次数：${record.totalCalls} 次（单次任务完成 5 步裁决，压缩重复上下文；非按调用次数计费）`,
    `- Prompt / Completion tokens：${record.promptTokens} / ${record.completionTokens}`,
    `- 耗时：${(record.durationMs / 1000).toFixed(1)}s`,
    '',
  )

  return lines.join('\n')
}

export function runRecordToJson(record: RunRecord): string {
  return JSON.stringify(record, null, 2)
}

export function downloadTextFile(filename: string, text: string, mimeType: string): void {
  const blob = new Blob([text], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export function exportFilename(record: RunRecord, ext: string): string {
  const safe = record.stockId.replace(/[^A-Za-z0-9._-]/g, '')
  const stamp = new Date(record.startedAt).toISOString().slice(0, 10)
  return `bianlun-${safe}-${record.id}-${stamp}.${ext}`
}

/** 将「盘前情景决策卡」渲染为高质感 1200×675 PNG 图片一键保存（零硬字幕，纯净终端排版）。 */
export function exportDecisionCardPng(record: RunRecord): void {
  const canvas = document.createElement('canvas')
  canvas.width = 1200
  canvas.height = 675
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const grad = ctx.createLinearGradient(0, 0, 1200, 675)
  grad.addColorStop(0, '#070a12')
  grad.addColorStop(1, '#111625')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 1200, 675)

  // 香槟金边框与四角准星
  ctx.strokeStyle = 'rgba(230, 184, 92, 0.5)'
  ctx.lineWidth = 2
  ctx.strokeRect(28, 28, 1144, 619)

  ctx.fillStyle = '#e6b85c'
  ctx.font = '700 16px monospace'
  ctx.fillText('BIANLUN IC // 辩论 AGENT 私人投委会 · 盘前情景决策卡', 60, 76)

  ctx.fillStyle = '#f8fafc'
  ctx.font = '900 40px "PingFang SC", sans-serif'
  ctx.fillText(`${record.stockName} (${record.stockId})`, 60, 134)

  const { rating, indicators, holding, holdingMetrics } = record
  const isBull = rating.level === '买入' || rating.level === '增持'
  const isBear = rating.level === '减持' || rating.level === '卖出'
  ctx.fillStyle = isBull ? '#ef4444' : isBear ? '#10b981' : '#e6b85c'
  ctx.font = '900 44px "PingFang SC", sans-serif'
  ctx.fillText(`${rating.level}  ·  ${rating.confidence}%`, 60, 200)

  ctx.fillStyle = '#94a3b8'
  ctx.font = '600 18px monospace'
  const holdLine =
    holding && holdingMetrics
      ? `现价 ${holding.currentPrice.toFixed(2)} | 成本 ${holding.costPrice.toFixed(2)} (${holdingMetrics.unrealizedPnlPct >= 0 ? '+' : ''}${holdingMetrics.unrealizedPnlPct}%) | 仓位 ${holding.positionPct}% (安全上限 ${indicators.kellyCapPct}%)`
      : `MA5 ${indicators.ma5} | MA20 ${indicators.ma20} | 波动率 ${indicators.volatility}% | 凯利上限 ${indicators.kellyCapPct}%`
  ctx.fillText(holdLine, 60, 244)

  const drawWrap = (text: string, x: number, y: number, maxW: number, lh: number) => {
    let line = ''
    let cy = y
    for (const ch of text) {
      if (ctx.measureText(line + ch).width > maxW) {
        ctx.fillText(line, x, cy)
        line = ch
        cy += lh
      } else {
        line += ch
      }
    }
    if (line) ctx.fillText(line, x, cy)
    return cy + lh
  }

  ctx.fillStyle = '#e2e8f0'
  ctx.font = '700 22px "PingFang SC", sans-serif'
  let nextY = drawWrap(`终审定调：${rating.summary}`, 60, 298, 1080, 34)

  if (rating.actionPlan) {
    ctx.fillStyle = 'rgba(230, 184, 92, 0.12)'
    ctx.fillRect(60, nextY + 6, 1080, 104)
    ctx.strokeStyle = 'rgba(230, 184, 92, 0.45)'
    ctx.strokeRect(60, nextY + 6, 1080, 104)
    ctx.fillStyle = '#fde68a'
    ctx.font = '700 22px "PingFang SC", sans-serif'
    ctx.fillText(`盘前情景：${rating.actionPlan.headline}`, 82, nextY + 44)
    ctx.fillStyle = '#cbd5e1'
    ctx.font = '600 17px monospace'
    ctx.fillText(
      `区间 ${rating.actionPlan.entryZone}   |   硬止损 ${rating.actionPlan.stopLossPrice}   |   目标止盈 ${rating.actionPlan.takeProfitPrice}   |   安全仓位 ≤${rating.actionPlan.maxPositionPct}%`,
      82,
      nextY + 84,
    )
    nextY += 132
  }

  const vetoHit = rating.guardrails.find((g) => g.severity === 'veto')
  if (vetoHit) {
    ctx.save()
    ctx.translate(970, 140)
    ctx.rotate(-0.14)
    ctx.strokeStyle = '#ef4444'
    ctx.lineWidth = 4
    ctx.strokeRect(-140, -34, 280, 68)
    ctx.fillStyle = 'rgba(239, 68, 68, 0.16)'
    ctx.fillRect(-140, -34, 280, 68)
    ctx.fillStyle = '#fca5a5'
    ctx.font = '900 22px monospace'
    ctx.textAlign = 'center'
    ctx.fillText('RISK VETO · 风控强刹', 0, 8)
    ctx.restore()
  }

  ctx.fillStyle = '#94a3b8'
  ctx.font = '16px "PingFang SC", sans-serif'
  if (rating.invalidation) {
    drawWrap(`失效条件：${rating.invalidation}`, 60, Math.min(nextY + 18, 565), 1080, 26)
  }

  ctx.fillStyle = '#64748b'
  ctx.font = '14px monospace'
  ctx.fillText(
    `5-STEP HETEROGENEOUS IC · ${record.totalCalls} CALLS · NOT FINANCIAL ADVICE · ${new Date(record.startedAt).toLocaleString('zh-CN')}`,
    60,
    626,
  )

  const a = document.createElement('a')
  a.download = exportFilename(record, 'png')
  a.href = canvas.toDataURL('image/png')
  a.click()
}
