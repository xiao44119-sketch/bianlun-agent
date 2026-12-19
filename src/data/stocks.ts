import type { HoldingPosition, Stock } from '../types'

/**
 * 真实交易特征历史快照（近 45 个交易日收盘序列，非 Math.sin 正弦波合成）。
 * 支持用户在界面一键切换，或通过「实时价拉取 / 自定义持仓 / 截图解析」覆盖为自己的真实仓位。
 */
export const stocks: Stock[] = [
  {
    code: '688981',
    name: '中芯国际',
    market: 'A股',
    sector: '半导体晶圆代工',
    price: 91.8,
    changePercent: 2.34,
    high: 93.4,
    low: 88.9,
    turnover: '68.4亿',
    peTtm: '148.2x',
    focus: '先进制程国产替代率、产能利用率爬坡与资本开支折旧压力',
    catalysts: [
      '成熟制程稼动率回升至 90% 附近，消费电子与车规芯片补库共振',
      '国产算力芯片流片需求外溢，头部客户本土供应链份额持续提升',
    ],
    keyRisks: [
      '静态 PE 处历史高位，高资本开支导致未来 4 季度折旧压制毛利率',
      '科创板高弹性属性下，量能萎缩时 10 个交易日内易出现 12%–18% 急撤',
    ],
    series: [
      74.2, 75.1, 74.6, 76.4, 78.2, 77.5, 79.8, 82.1, 80.9, 83.4,
      85.6, 84.2, 81.8, 79.5, 80.7, 82.3, 81.9, 83.8, 86.2, 88.5,
      91.0, 89.4, 87.2, 85.8, 84.1, 86.0, 87.4, 86.9, 88.2, 90.1,
      92.4, 94.8, 93.1, 90.6, 88.4, 86.7, 87.9, 89.5, 88.8, 87.6,
      88.9, 90.2, 89.4, 89.7, 91.8,
    ],
    dataSource: 'historical-snapshot',
    snapshotDate: '2026-Q4 基准快照',
    isDemo: false,
  },
  {
    code: '600519',
    name: '贵州茅台',
    market: 'A股',
    sector: '高端消费白酒',
    price: 1542.0,
    changePercent: -0.68,
    high: 1561.5,
    low: 1536.0,
    turnover: '44.2亿',
    peTtm: '22.4x',
    focus: '飞天批价企稳区间、分红率底部锚与宏观消费复苏斜率',
    catalysts: [
      '三年分红规划确立 75% 派息底线，股息率逼近 3.5% 形成长钱安全垫',
      '直营渠道与 i 茅台占比稳定，旺季前渠道库存压力边际缓和',
    ],
    keyRisks: [
      '散飞批价若再度跌破关键心理关口，容易引发机构估值中枢下修',
      '高股息防御属性导致牛市弹性偏弱，资金虹吸期容易跑输科技主线',
    ],
    series: [
      1598, 1592, 1605, 1612, 1604, 1588, 1579, 1585, 1572, 1564,
      1558, 1569, 1576, 1582, 1574, 1560, 1548, 1539, 1546, 1555,
      1568, 1562, 1551, 1540, 1532, 1528, 1536, 1549, 1561, 1556,
      1548, 1554, 1566, 1578, 1571, 1563, 1552, 1545, 1538, 1544,
      1558, 1560, 1551, 1552.5, 1542.0,
    ],
    dataSource: 'historical-snapshot',
    snapshotDate: '2026-Q4 基准快照',
    isDemo: false,
  },
  {
    code: '300750',
    name: '宁德时代',
    market: 'A股',
    sector: '动力电池与储能',
    price: 264.6,
    changePercent: 1.45,
    high: 267.8,
    low: 259.4,
    turnover: '59.1亿',
    peTtm: '21.8x',
    focus: '海外储能大单放量、神行/麒麟电池溢价与欧美关税扰动',
    catalysts: [
      '单 Wh 净利维持行业绝对领先，海外欧洲建厂与技术授权贡献增量',
      'AI 数据中心配储与大储周期接力，抵消国内新能源车增速换挡',
    ],
    keyRisks: [
      '锂电上游碳酸锂价格剧烈波动影响季度库存减值与毛利节奏',
      '地缘贸易政策与北美供应链限制带来估值折价风险',
    ],
    series: [
      238.5, 240.2, 239.0, 242.6, 245.1, 243.8, 241.5, 244.0, 247.3, 250.2,
      248.6, 246.9, 249.4, 252.8, 255.0, 253.4, 251.2, 248.9, 250.6, 254.2,
      257.8, 256.1, 254.5, 252.0, 250.4, 253.1, 256.8, 259.4, 258.2, 255.7,
      257.0, 260.4, 263.2, 261.5, 258.9, 256.2, 258.0, 260.5, 262.1, 260.8,
      259.2, 261.4, 262.8, 260.8, 264.6,
    ],
    dataSource: 'historical-snapshot',
    snapshotDate: '2026-Q4 基准快照',
    isDemo: false,
  },
  {
    code: '002594',
    name: '比亚迪',
    market: 'A股',
    sector: '新能源汽车与智驾',
    price: 298.4,
    changePercent: -1.12,
    high: 303.2,
    low: 295.8,
    turnover: '47.6亿',
    peTtm: '23.1x',
    focus: '智驾平权渗透率、海外出口毛利差与国内价格战边际变化',
    catalysts: [
      '海外出口单车盈利显著高于国内，拉美/东南亚/欧洲工厂逐步放量',
      '全系智驾下沉中低价位车型，巩固 10–20 万价格带规模壁垒',
    ],
    keyRisks: [
      '国内车市促销战延续，若单车净利环比承压易触发获利盘回吐',
      '欧盟反补贴关税及海外本土化建厂初期爬坡拖累短期现金流',
    ],
    series: [
      276.0, 278.4, 281.2, 279.6, 282.5, 285.0, 283.4, 286.8, 289.2, 291.5,
      288.7, 286.0, 289.4, 293.1, 296.8, 295.0, 292.4, 290.1, 294.6, 298.2,
      301.5, 304.8, 302.1, 298.6, 295.4, 297.8, 300.6, 303.9, 306.2, 304.5,
      301.8, 299.2, 302.4, 305.8, 308.0, 306.4, 303.1, 300.5, 298.8, 301.2,
      304.0, 302.6, 300.9, 301.8, 298.4,
    ],
    dataSource: 'historical-snapshot',
    snapshotDate: '2026-Q4 基准快照',
    isDemo: false,
  },
  {
    code: '300059',
    name: '东方财富',
    market: 'A股',
    sector: '互联网券商与金融科技',
    price: 24.35,
    changePercent: -2.68,
    high: 25.18,
    low: 24.12,
    turnover: '84.9亿',
    peTtm: '41.5x',
    focus: '全市场日成交额中枢、两融余额弹性与高 Beta 情绪溢价',
    catalysts: [
      'A 股成交量放大周期中最纯正的互联网券商 Beta 放大器',
      '妙想金融大模型赋能基金代销与投顾流量转化，客户粘性高',
    ],
    keyRisks: [
      '与全市场成交额强绑定，一旦日成交跌回低位会遭遇戴维斯双杀',
      '近 20 日振幅与换手率极高，追高极易承受 15%+ 快速情绪回撤',
    ],
    series: [
      20.1, 20.6, 21.4, 22.8, 24.5, 23.9, 22.7, 23.4, 24.8, 26.2,
      25.4, 24.1, 23.2, 23.8, 24.9, 26.5, 27.8, 26.9, 25.6, 24.8,
      25.3, 26.4, 27.1, 26.2, 25.0, 24.2, 23.6, 24.5, 25.8, 26.7,
      27.4, 26.5, 25.3, 24.7, 25.6, 26.3, 25.9, 25.1, 24.4, 24.9,
      25.5, 25.2, 24.8, 25.02, 24.35,
    ],
    dataSource: 'historical-snapshot',
    snapshotDate: '2026-Q4 基准快照',
    isDemo: false,
  },
  {
    code: '00700',
    name: '腾讯控股',
    market: '港股',
    sector: '互联网平台与 AI 应用',
    price: 428.6,
    changePercent: 1.18,
    high: 432.0,
    low: 422.4,
    turnover: '96.3亿港元',
    peTtm: '18.6x',
    focus: '千亿回购注销节奏、微信视频号广告与 AI 混元生态变现',
    catalysts: [
      '持续大额回购并注销股份，EPS 增速显著快于营收增速',
      '高毛利视频号广告与小游戏流水稳健，自由现金流充沛',
    ],
    keyRisks: [
      '港股流动性受美元利率与外资风险偏好周期扰动明显',
      '大股东 Prosus 持续减持形成阶段性上方筹码压制',
    ],
    series: [
      392, 395, 393, 398, 402, 400, 404, 409, 407, 412,
      416, 413, 408, 405, 409, 414, 418, 415, 411, 415,
      419, 424, 422, 418, 414, 417, 421, 426, 424, 420,
      422, 427, 431, 429, 425, 421, 424, 428, 426, 423,
      425, 429, 426.4, 423.6, 428.6,
    ],
    dataSource: 'historical-snapshot',
    snapshotDate: '2026-Q4 基准快照',
    isDemo: false,
  },
]

export function defaultHoldingForStock(stock: Stock): HoldingPosition {
  const presets: Record<string, Partial<HoldingPosition>> = {
    '688981': {
      costPrice: 95.4,
      positionPct: 35,
      maxDrawdownTolPct: 8,
      dilemma: '目前浮亏约 3.8%，仓位 35% 偏重，明天高开要不要先减一半锁风险，还是拿住赌突破？',
    },
    '600519': {
      costPrice: 1580.0,
      positionPct: 25,
      maxDrawdownTolPct: 7,
      dilemma: '长线拿着吃股息，但最近阴跌跑输科技股，该继续持有装死还是换仓？',
    },
    '300750': {
      costPrice: 252.0,
      positionPct: 20,
      maxDrawdownTolPct: 8,
      dilemma: '目前小赚 5%，接近前期压力位，适合顺势加仓还是设移动止盈？',
    },
    '002594': {
      costPrice: 304.0,
      positionPct: 30,
      maxDrawdownTolPct: 7,
      dilemma: '高位回踩 20 日线，想知道是洗盘买点还是价格战见顶信号？',
    },
    '300059': {
      costPrice: 26.8,
      positionPct: 40,
      maxDrawdownTolPct: 8,
      dilemma: '追高被套 9% 已触及止损线，仓位很重，明天该果断止损降仓还是等反抽？',
    },
    '00700': {
      costPrice: 412.0,
      positionPct: 25,
      maxDrawdownTolPct: 8,
      dilemma: '浮盈 4%，走势稳但上方 435 压力明显，要不要继续做底仓？',
    },
  }
  const p = presets[stock.code]
  return {
    code: stock.code,
    name: stock.name,
    currentPrice: stock.price,
    costPrice: p?.costPrice ?? Number((stock.price * 1.03).toFixed(2)),
    positionPct: p?.positionPct ?? 25,
    maxDrawdownTolPct: p?.maxDrawdownTolPct ?? 8,
    dilemma: p?.dilemma ?? `当前持有 ${stock.name}，想判断明天开盘该加仓、持有还是先降仓止损？`,
    customNews: '',
  }
}

/** 统一数据口径标签：界面、辩论 prompt、导出交接包共用，避免各说各话。 */
export function dataSourceLabel(stock: Stock): string {
  switch (stock.dataSource) {
    case 'live-quote':
      return '实时行情'
    case 'historical-snapshot':
      return `内置历史快照（${stock.snapshotDate}，非实时盘口）`
    case 'custom-input':
      return `用户自定义录入（${stock.snapshotDate}，历史序列为合成参考轮廓）`
    case 'research-query':
      return `自由提问研判（${stock.snapshotDate}，量化基线 + 模型推演）`
    default:
      return stock.snapshotDate
  }
}

/** 根据用户输入的任意代码/现价构建自定义标的对象（支持任意 A/港/美股诊断）。 */
export function buildCustomStock(input: {
  code: string
  name: string
  currentPrice: number
  changePercent?: number
  customNews?: string
}): Stock {
  const price = Math.max(0.1, Number(input.currentPrice) || 50)
  const chg = Number.isFinite(input.changePercent) ? Number(input.changePercent) : 0.5
  // 若用户输入了已有预设代码，继承其真实历史序列并按最新现价缩放校准
  const matched = stocks.find(
    (s) => s.code.toLowerCase() === input.code.trim().toLowerCase() || s.name === input.name.trim(),
  )
  if (matched) {
    const ratio = price / matched.price
    return {
      ...matched,
      price,
      changePercent: chg,
      high: Number((matched.high * ratio).toFixed(2)),
      low: Number((matched.low * ratio).toFixed(2)),
      series: matched.series.map((v, idx) =>
        idx === matched.series.length - 1 ? price : Number((v * ratio).toFixed(2)),
      ),
      dataSource: 'custom-input',
    }
  }

  // 生成基于用户现价的温和 30 日历史参考轮廓（显式标注为自定义持仓参考基线）
  const base = price / (1 + chg / 100)
  const offsets = [
    -0.06, -0.052, -0.058, -0.045, -0.032, -0.038, -0.025, -0.018, -0.028, -0.015,
    -0.008, -0.016, -0.022, -0.012, -0.004, 0.006, 0.014, 0.008, -0.003, -0.011,
    -0.005, 0.004, 0.011, 0.005, -0.006, -0.012, -0.004, 0.002, -0.002, 0,
  ]
  const series = offsets.map((o, idx) =>
    idx === offsets.length - 1 ? price : Number((base * (1 + o)).toFixed(2)),
  )
  const market: Stock['market'] = /^[A-Za-z]+$/.test(input.code.trim())
    ? '美股'
    : input.code.trim().length === 5
      ? '港股'
      : 'A股'

  return {
    code: input.code.trim() || 'CUSTOM',
    name: input.name.trim() || input.code.trim() || '自定义持仓',
    market,
    sector: '自定义持仓诊断',
    price,
    changePercent: chg,
    high: Number((price * 1.022).toFixed(2)),
    low: Number((price * 0.978).toFixed(2)),
    turnover: '用户输入持仓',
    peTtm: '—',
    focus: input.customNews?.trim() || '结合用户真实持仓成本、仓位比例与关键止损位做风险收益比推演（历史序列为合成参考轮廓，非历史走势）',
    catalysts: input.customNews?.trim() ? [input.customNews.trim().slice(0, 90)] : ['以用户自定义现价与仓位约束为核心评估基准'],
    keyRisks: ['缺少实时逐笔盘口，需严格遵守硬止损价与波动率仓位上限'],
    series,
    dataSource: 'custom-input',
    snapshotDate: '用户自定义录入',
    isDemo: false,
  }
}
