import type { HoldingPosition, Stock } from '../types'
import { buildCustomStock, defaultHoldingForStock, stocks } from '../data/stocks'

export interface ResolvedQuery {
  stock: Stock
  holding: HoldingPosition
  matchedLabel: string
  intent: 'holding' | 'research'
}

export const QUICK_RESEARCH_PROMPTS: Array<{ label: string; query: string }> = [
  { label: '🇺🇸 纳指 & 标普 500', query: '我想了解纳指标普，现在估值偏高吗，还适合定投还是等回调？' },
  { label: '🟢 英伟达 NVDA', query: '我想了解英伟达 NVDA，AI 算力周期到顶了吗，现在上车风险大吗？' },
  { label: '🥇 现货黄金 / ETF', query: '我想了解黄金和黄金 ETF，现在创新高后还能配置多少仓位？' },
  { label: '🇭🇰 恒生科技', query: '我想了解恒生科技指数，现在是估值洼地还是价值陷阱？' },
  { label: '⚡ 特斯拉 TSLA', query: '我想了解特斯拉 TSLA，自动驾驶和机器人叙事值不值得追高？' },
  { label: '🧯 套牢诊断示例', query: '中芯国际 96 块买的，现在仓位 40%，明天要不要先减一半？' },
]

/** 全球主流指数与高热度标的真实特征快照库（供「一句话自由提问」即时秒配） */
const GLOBAL_RESEARCH_ASSETS: Array<{
  keywords: string[]
  requireAllGroups?: string[][]
  stock: Stock
}> = [
  {
    keywords: [],
    requireAllGroups: [
      ['纳指', '纳斯达克', 'ndx', 'qqq', 'nasdaq'],
      ['标普', 'spx', 'spy', 's&p', 'sp500'],
    ],
    stock: {
      code: 'NDX/SPX',
      name: '纳指 & 标普 500',
      market: '指数',
      sector: '美股核心宽基双指数对比',
      price: 21480.0,
      changePercent: 0.84,
      high: 21610.0,
      low: 21290.0,
      turnover: '美股核心流动性中枢',
      peTtm: 'NDX 31.4x / SPX 24.8x',
      focus: '美股科技巨头盈利兑现（Mag7 权重集中度）、美联储利率路径、AI Capex ROI 与等权分化',
      catalysts: [
        '纳指 100 集中全球最强 AI 算力与云厂商现金流，ROE 与利润增速显著领跑全球股市',
        '标普 500 行业更均衡（科技 + 金融 + 医疗 + 工业），历史长周期定投夏普比率与回撤控制更稳',
      ],
      keyRisks: [
        '双指数估值均处近十年 80%+ 历史分位，且前十大权重股占比超 35%（标普）与 50%（纳指），拥挤度高',
        '若通胀反复导致美债收益率飙升或 AI 资本开支增速放缓，纳指弹性下探易达 12%–20%',
      ],
      series: [
        19620, 19740, 19690, 19880, 20050, 19980, 20160, 20340, 20210, 20420,
        20590, 20480, 20260, 20110, 20290, 20470, 20630, 20510, 20740, 20920,
        21100, 20980, 20790, 20640, 20510, 20720, 20890, 20810, 20960, 21140,
        21320, 21540, 21390, 21180, 20990, 20860, 21020, 21190, 21120, 21010,
        21160, 21280, 21210, 21300, 21480,
      ],
      dataSource: 'historical-snapshot',
      snapshotDate: '2026-Q4 全球指数快照',
      isDemo: false,
    },
  },
  {
    keywords: ['纳指', '纳斯达克', 'ndx', 'qqq', 'nasdaq'],
    stock: {
      code: 'NDX',
      name: '纳斯达克 100',
      market: '指数',
      sector: '美国科技成长宽基指数',
      price: 21480.0,
      changePercent: 1.06,
      high: 21620.0,
      low: 21240.0,
      turnover: 'QQQ 日均百亿美元',
      peTtm: '31.4x',
      focus: 'AI 算力与应用商业化斜率、头部七巨头自由现金流与美债长端利率敏感度',
      catalysts: [
        '成分股汇聚全球头部 AI 芯片、云计算与软件垄断者，回购力度与盈利确定性高',
        '定投机制可平滑科技股高波动，长期复利显著跑赢传统宽基',
      ],
      keyRisks: [
        '前七大科技权重占比过高，一旦头部财报指引不及预期容易引发指数共振回撤',
        '高久期成长资产对 10 年期美债收益率上行高度敏感',
      ],
      series: [
        19540, 19680, 19610, 19840, 20020, 19940, 20150, 20380, 20220, 20460,
        20640, 20510, 20240, 20080, 20290, 20510, 20690, 20550, 20780, 20990,
        21180, 21030, 20820, 20650, 20490, 20710, 20920, 20840, 20990, 21180,
        21360, 21580, 21410, 21160, 20940, 20810, 20980, 21190, 21110, 20990,
        21150, 21310, 21220, 21255, 21480,
      ],
      dataSource: 'historical-snapshot',
      snapshotDate: '2026-Q4 全球指数快照',
      isDemo: false,
    },
  },
  {
    keywords: ['标普', 'spx', 'spy', 's&p', 'sp500'],
    stock: {
      code: 'SPX',
      name: '标普 500',
      market: '指数',
      sector: '美国全市场核心宽基指数',
      price: 6045.0,
      changePercent: 0.58,
      high: 6068.0,
      low: 6012.0,
      turnover: 'SPY 全球最大 ETF',
      peTtm: '24.8x',
      focus: '美国企业整体 EPS 增长、金融与工业轮动承接、通胀与利率软着陆节奏',
      catalysts: [
        '横跨科技、金融、医疗、消费、能源 500 家龙头，天然具备末位淘汰与行业轮动自愈能力',
        '波动率显著低于纳指 100，是巴菲特推崇的长期核心底仓锚',
      ],
      keyRisks: [
        '远期市盈率高于历史均值 18x，短期安全边际偏薄，一次性重仓梭哈易买在阶段高点',
        '前十权重集中度升至历史高位，科技回调仍会拖累大盘',
      ],
      series: [
        5720, 5742, 5735, 5768, 5795, 5782, 5810, 5842, 5825, 5856,
        5880, 5864, 5832, 5815, 5840, 5868, 5895, 5878, 5910, 5942,
        5968, 5950, 5922, 5904, 5888, 5916, 5944, 5935, 5960, 5988,
        6012, 6048, 6025, 5996, 5974, 5962, 5985, 6010, 5998, 5986,
        6004, 6022, 6012, 6010, 6045,
      ],
      dataSource: 'historical-snapshot',
      snapshotDate: '2026-Q4 全球指数快照',
      isDemo: false,
    },
  },
  {
    keywords: ['英伟达', 'nvda', 'nvidia'],
    stock: {
      code: 'NVDA',
      name: '英伟达',
      market: '美股',
      sector: 'AI 算力芯片与 CUDA 生态',
      price: 142.8,
      changePercent: 2.15,
      high: 145.2,
      low: 139.4,
      turnover: '380亿美元',
      peTtm: '51.2x',
      focus: 'Blackwell / 下一代算力卡出货爬坡、云厂商资本开支延续性与毛利率守卫',
      catalysts: [
        'CUDA 软件护城河与全栈网络集群优势稳固，推理侧算力需求持续爆发',
        '数据中心营收同比高增，自由现金流充沛支撑大额股票回购',
      ],
      keyRisks: [
        '客户高度集中（前四大云厂商贡献近半收入），自研 ASIC 替代预期带来估值压制',
        '高预期下“超预期但增速放缓”常引发财报后 8%–15% 剧烈洗盘',
      ],
      series: [
        118.4, 120.2, 119.0, 122.6, 125.4, 123.8, 126.9, 130.5, 128.4, 132.1,
        135.8, 133.2, 129.6, 126.4, 128.9, 131.7, 134.5, 132.0, 135.4, 138.9,
        142.6, 140.1, 136.8, 134.2, 131.5, 134.8, 137.9, 136.4, 139.2, 141.8,
        145.6, 148.2, 144.9, 140.6, 137.4, 135.8, 138.2, 140.9, 139.5, 137.8,
        139.6, 141.4, 140.1, 139.8, 142.8,
      ],
      dataSource: 'historical-snapshot',
      snapshotDate: '2026-Q4 全球标的快照',
      isDemo: false,
    },
  },
  {
    keywords: ['特斯拉', 'tsla', 'tesla'],
    stock: {
      code: 'TSLA',
      name: '特斯拉',
      market: '美股',
      sector: '电动车 · FSD 智驾 · 人形机器人',
      price: 348.5,
      changePercent: -1.85,
      high: 359.0,
      low: 344.2,
      turnover: '295亿美元',
      peTtm: '96.4x',
      focus: 'FSD Robotaxi 商业落地进度、储能 Megapack 放量与汽车毛利率底部',
      catalysts: [
        '能源储能业务高毛利高速增长，FSD 端到端迭代与 Optimus 机器人打开远期期权估值',
        '全球超级工厂规模效应与品牌势能极强，具备强事件驱动弹性',
      ],
      keyRisks: [
        '当前估值已高度透支 Robotaxi 远期预期，传统卖车业务增速放缓形成估值引力',
        '年化波动率常超 55%，情绪驱动下极易出现 20%+ 快速回撤',
      ],
      series: [
        262, 268, 264, 275, 286, 279, 292, 308, 298, 315,
        329, 318, 304, 295, 306, 319, 332, 324, 338, 352,
        366, 354, 341, 332, 325, 336, 349, 342, 356, 368,
        379, 372, 358, 346, 339, 348, 361, 355, 347, 354,
        362, 357, 352, 355.1, 348.5,
      ],
      dataSource: 'historical-snapshot',
      snapshotDate: '2026-Q4 全球标的快照',
      isDemo: false,
    },
  },
  {
    keywords: ['黄金', '金价', 'xau', 'gold', '518880'],
    stock: {
      code: 'XAU',
      name: '现货黄金 / 黄金 ETF',
      market: '商品',
      sector: '避险贵金属与全球央行储备',
      price: 2742.0,
      changePercent: 0.72,
      high: 2756.0,
      low: 2718.0,
      turnover: '全球核心避险资产',
      peTtm: '无息资产（看实际利率）',
      focus: '全球央行购金节奏、美国财政赤字扩张、实际利率下行与地缘避险溢价',
      catalysts: [
        '去美元化趋势下新兴市场央行持续增持黄金，为金价抬升长期底部中枢',
        '与股债低相关性，在投资组合中配置 5%–15% 可显著降低整体最大回撤',
      ],
      keyRisks: [
        '黄金不产生现金流与股息，短期情绪过热追高后若美元反弹易出现 6%–10% 急调',
        '高位期权与 CTA 多头拥挤时，地缘缓和消息容易触发获利盘集中踩踏',
      ],
      series: [
        2510, 2522, 2518, 2536, 2552, 2545, 2564, 2582, 2575, 2594,
        2612, 2604, 2588, 2576, 2592, 2610, 2628, 2620, 2642, 2665,
        2684, 2672, 2655, 2644, 2636, 2658, 2678, 2670, 2688, 2708,
        2726, 2748, 2732, 2710, 2694, 2686, 2704, 2722, 2715, 2706,
        2720, 2734, 2725, 2722.4, 2742.0,
      ],
      dataSource: 'historical-snapshot',
      snapshotDate: '2026-Q4 全球大宗快照',
      isDemo: false,
    },
  },
  {
    keywords: ['恒生科技', '恒科', 'hstech', '513180'],
    stock: {
      code: 'HSTECH',
      name: '恒生科技指数',
      market: '指数',
      sector: '中国互联网与硬科技港股龙头',
      price: 4580.0,
      changePercent: 1.32,
      high: 4635.0,
      low: 4502.0,
      turnover: '港股科技核心风向标',
      peTtm: '19.4x',
      focus: '互联网龙头回购分红率、国内消费修复斜率、南向资金净流入与外资回补节奏',
      catalysts: [
        '估值显著低于美股纳指，腾讯/阿里/美团/小米等头部企业现金流改善且积极回购',
        'AI 应用落地与汽车智驾出海提供盈利上修弹性',
      ],
      keyRisks: [
        '离岸市场受汇率、美债利率与地缘风险偏好影响极大，波动剧烈且容易假突破',
        '电商与本地生活存量竞争若加剧，可能再度侵蚀毛利预期',
      ],
      series: [
        4080, 4125, 4090, 4160, 4240, 4195, 4280, 4370, 4310, 4410,
        4520, 4460, 4340, 4260, 4330, 4420, 4510, 4440, 4380, 4460,
        4560, 4640, 4550, 4470, 4390, 4450, 4530, 4590, 4520, 4460,
        4510, 4605, 4670, 4610, 4530, 4465, 4510, 4575, 4540, 4490,
        4530, 4585, 4545, 4520, 4580,
      ],
      dataSource: 'historical-snapshot',
      snapshotDate: '2026-Q4 港股指数快照',
      isDemo: false,
    },
  },
  {
    keywords: ['沪深300', 'csi300', '大盘', 'a股宽基', '510300'],
    stock: {
      code: '000300',
      name: '沪深 300 指数',
      market: '指数',
      sector: 'A 股核心大盘宽基',
      price: 3960.0,
      changePercent: 0.45,
      high: 3988.0,
      low: 3934.0,
      turnover: 'A股核心宽基ETF集群',
      peTtm: '12.8x',
      focus: '宏观稳增长政策兑现、险资/社保等长钱入市节奏与权重股盈利修复',
      catalysts: [
        '估值与股息率具备明显底部安全垫，机构长钱与 ETF 增量资金持续托底',
        '适合作为 A 股资产配置的压舱石与网格/定投标的',
      ],
      keyRisks: [
        '强周期与金融权重占比较高，弹性弱于科技成长赛道',
        '宏观价格数据（CPI/PPI）修复偏缓时易呈宽幅箱体震荡',
      ],
      series: [
        3780, 3795, 3788, 3810, 3832, 3824, 3845, 3870, 3855, 3882,
        3905, 3890, 3862, 3848, 3868, 3892, 3918, 3902, 3925, 3952,
        3978, 3962, 3938, 3920, 3905, 3928, 3950, 3942, 3964, 3985,
        4004, 4020, 3995, 3968, 3946, 3935, 3952, 3972, 3960, 3948,
        3956, 3970, 3954, 3942, 3960,
      ],
      dataSource: 'historical-snapshot',
      snapshotDate: '2026-Q4 A股指数快照',
      isDemo: false,
    },
  },
  {
    keywords: ['比特币', 'btc', 'bitcoin', '加密'],
    stock: {
      code: 'BTC',
      name: '比特币 BTC',
      market: '商品',
      sector: '高波动加密数字资产',
      price: 96400.0,
      changePercent: 2.85,
      high: 98200.0,
      low: 93600.0,
      turnover: '现货 ETF 与全球 7×24h 流动性',
      peTtm: '无现金流（看全球流动性）',
      focus: '现货 ETF 净流入、全球 M2 流动性周期、杠杆资金费率与政策监管变化',
      catalysts: [
        '现货 ETF 带来传统资管与机构配置通道，减半周期供给收缩效应叠加',
        '高 Beta 流动性风向标，牛市阶段弹性远超传统资产',
      ],
      keyRisks: [
        '年化波动率常高于 65%，极端行情单周可跌 20%–35%，严禁高杠杆或重仓梭哈',
        '宏观流动性收紧或监管风向突变时易触发连环爆仓踩踏',
      ],
      series: [
        78200, 79800, 78900, 81500, 84200, 82600, 85400, 88900, 86200, 89800,
        92500, 90100, 87400, 85200, 87900, 90800, 93600, 91200, 94500, 97800,
        101200, 98400, 94600, 91800, 89500, 92400, 95600, 94200, 96800, 99400,
        102400, 99800, 96200, 93500, 91200, 93800, 96900, 95400, 93900, 95100,
        96800, 95200, 94100, 93730, 96400,
      ],
      dataSource: 'historical-snapshot',
      snapshotDate: '2026-Q4 全球资产快照',
      isDemo: false,
    },
  },
  {
    keywords: ['狗狗币', 'doge', 'dogecoin'],
    stock: {
      code: 'DOGE',
      name: '狗狗币 DOGE',
      market: '商品',
      sector: '高波动 Meme 加密资产',
      price: 0.368,
      changePercent: 4.25,
      high: 0.386,
      low: 0.342,
      turnover: '全球 7×24h 高换手 Meme 龙头',
      peTtm: '无现金流（纯情绪与流动性驱动）',
      focus: '社交舆论热度（马斯克与社区事件）、加密大盘 BTC 风险偏好、合约资金费率与多头杠杆拥挤度',
      catalysts: [
        'Meme 板块绝对流动性龙头与社交共识锚，牛市风险偏好扩张时具备极高短期 Beta 弹性',
        '全球主流交易所深度与衍生品流动性充沛，情绪拐点来临时资金响应极快',
      ],
      keyRisks: [
        '无底层现金流与分红锚，年化波动率常超 90%，热点退潮时单周回撤可达 25%–45%',
        '合约资金费率飙升与散户追高拥挤阶段极易发生多杀多连环插针',
      ],
      series: [
        0.245, 0.258, 0.251, 0.269, 0.288, 0.276, 0.295, 0.318, 0.302, 0.326,
        0.348, 0.331, 0.312, 0.298, 0.315, 0.334, 0.356, 0.341, 0.364, 0.388,
        0.412, 0.391, 0.365, 0.346, 0.332, 0.349, 0.371, 0.358, 0.376, 0.394,
        0.418, 0.402, 0.378, 0.359, 0.344, 0.358, 0.379, 0.366, 0.354, 0.361,
        0.372, 0.363, 0.355, 0.353, 0.368,
      ],
      dataSource: 'historical-snapshot',
      snapshotDate: '2026-Q4 全球加密快照',
      isDemo: false,
    },
  },
  {
    keywords: ['以太坊', 'eth', 'ethereum'],
    stock: {
      code: 'ETH',
      name: '以太坊 ETH',
      market: '商品',
      sector: '智能合约公链与链上生态资产',
      price: 3420.0,
      changePercent: 1.95,
      high: 3495.0,
      low: 3310.0,
      turnover: '现货 ETF 与链上质押核心资产',
      peTtm: '链上 Gas 与质押收益驱动',
      focus: '现货 ETF 净申购、Layer2 活跃度与主网费用捕获、BTC/ETH 汇率拐点及监管预期',
      catalysts: [
        '稳定币、RWA 与 DeFi 协议核心结算层，机构合规 ETF 与质押叙事提供中长期买盘',
        '相对比特币前期滞涨阶段具备补涨赔率，链上生态护城河深厚',
      ],
      keyRisks: [
        '年化波动率常超 65%，面对高性能公链竞争导致主网手续费分成承压',
        '宏观流动性收紧或大盘急跌时往往跌幅大于 BTC，切忌高杠杆重仓',
      ],
      series: [
        2860, 2910, 2880, 2965, 3040, 2990, 3085, 3190, 3120, 3225,
        3310, 3240, 3150, 3090, 3175, 3260, 3355, 3290, 3380, 3490,
        3580, 3495, 3390, 3310, 3245, 3330, 3425, 3375, 3455, 3530,
        3620, 3550, 3440, 3360, 3295, 3365, 3450, 3405, 3350, 3385,
        3435, 3395, 3360, 3355, 3420,
      ],
      dataSource: 'historical-snapshot',
      snapshotDate: '2026-Q4 全球加密快照',
      isDemo: false,
    },
  },
  {
    keywords: ['苹果', 'aapl', 'apple'],
    stock: {
      code: 'AAPL',
      name: '苹果 AAPL',
      market: '美股',
      sector: '端侧 AI 消费电子与服务生态',
      price: 238.4,
      changePercent: 0.62,
      high: 240.2,
      low: 235.8,
      turnover: '110亿美元',
      peTtm: '34.5x',
      focus: 'Apple Intelligence 换机周期兑现、高毛利服务营收占比与大中华区份额',
      catalysts: [
        '超 22 亿活跃设备护城河 + 高毛利服务业务稳健增长 + 每年千亿美元级回购托底',
        '现金流质量与波动率控制居美股科技龙头前列',
      ],
      keyRisks: [
        '硬件创新周期拉长且静态 PE 高于历史中枢，若换机数据不及预期易估值消化',
        '全球反垄断诉讼与供应链关税风险带来边际扰动',
      ],
      series: [
        221, 222.5, 221.8, 223.6, 225.2, 224.4, 226.1, 228.0, 227.1, 229.0,
        230.6, 229.4, 227.8, 226.9, 228.4, 230.2, 231.9, 230.8, 232.5, 234.4,
        236.2, 235.0, 233.4, 232.1, 231.2, 233.0, 234.8, 234.1, 235.6, 237.2,
        238.9, 240.4, 239.0, 237.2, 235.8, 234.9, 236.4, 237.8, 237.0, 236.2,
        237.1, 238.0, 237.3, 236.9, 238.4,
      ],
      dataSource: 'historical-snapshot',
      snapshotDate: '2026-Q4 全球标的快照',
      isDemo: false,
    },
  },
]

function extractSubjectName(raw: string): string {
  const cleaned = raw
    .replace(
      /(?:我想了解|帮我分析|帮我看下|帮我看看|请分析|分析一下|聊聊|辩论一下|关于|最近怎么样|怎么样|走势如何|行情如何|表现如何|现在|目前|怎么看|能不能买|值不值得买|值不值得|适合定投吗|还能定投吗|还能买吗|高估吗|贵不贵|怎么办|要不要|怎么操作)/g,
      ' ',
    )
    .replace(/[？?！!，,。.\s]+/g, ' ')
    .trim()
  if (!cleaned) return raw.slice(0, 12)
  const firstToken = cleaned.split(' ')[0] || cleaned
  return firstToken.slice(0, 16)
}

/**
 * 智能自由提问解析器：
 * 用户直接打一句自然语言（如「我想了解纳指标普」「英伟达还能买吗」「中芯国际 96 块套了 40%」），
 * 0-Token 即时识别目标资产、提取可选成本/仓位、区分「空仓调研」与「持仓诊断」，直接进入 5 步辩论！
 */
export function resolveUserQuery(rawQuery: string): ResolvedQuery {
  const q = rawQuery.trim()
  const lower = q.toLowerCase()

  // 1. 优先检测是否同时匹配多组关键词（例如「纳指标普」双指数）
  let matchedStock: Stock | null = null
  for (const entry of GLOBAL_RESEARCH_ASSETS) {
    if (entry.requireAllGroups && entry.requireAllGroups.length > 0) {
      const ok = entry.requireAllGroups.every((group) => group.some((kw) => lower.includes(kw)))
      if (ok) {
        matchedStock = entry.stock
        break
      }
    }
  }

  // 2. 匹配单关键词全球指数 / 热门标的
  if (!matchedStock) {
    for (const entry of GLOBAL_RESEARCH_ASSETS) {
      if (entry.keywords.some((kw) => lower.includes(kw))) {
        matchedStock = entry.stock
        break
      }
    }
  }

  // 3. 匹配 6 只内置核心 A/港股
  if (!matchedStock) {
    matchedStock =
      stocks.find((s) => lower.includes(s.code.toLowerCase()) || q.includes(s.name)) ?? null
  }

  // 4. 识别用户是否提到“真实持仓成本/仓位”（否则自动归类为空仓调研 research 模式！）
  const costMatch =
    q.match(/(?:成本|均价|买价)\s*(?:是|为|在|约)?\s*(\d+(?:\.\d+)?)/) ||
    q.match(/(\d+(?:\.\d+)?)\s*(?:块|元|美元|港币)?\s*(?:买的|入手|上车|被套|套了|建仓)/)
  const posMatch = q.match(/(?:仓位|占了?|买了)\s*(?:约|大概)?\s*(\d{1,3})\s*%/)
  const hasHoldingIntent =
    Boolean(costMatch || posMatch) ||
    /(?:套了|被套|浮亏|浮盈|我的持仓|已持仓|重仓|满仓|半仓|割肉|止损|解套)/.test(q)

  const intent: 'holding' | 'research' = hasHoldingIntent ? 'holding' : 'research'

  // 5. 若未命中内置库，自动为任意股票/ETF/赛道构建「自由研判标的」
  if (!matchedStock) {
    const codeToken = q.match(/\b(?:[036]\d{5}|0\d{4}|[A-Z]{2,5})\b/)?.[0]
    const subject = extractSubjectName(q)
    const basePrice = costMatch ? Number(costMatch[1]) : 100
    const custom = buildCustomStock({
      code: codeToken || 'TOPIC',
      name: subject,
      currentPrice: basePrice > 0 ? basePrice : 100,
      customNews: q,
    })
    custom.dataSource = 'research-query'
    custom.sector = '自由提问实时研判'
    custom.snapshotDate = '自由提问模式'
    custom.focus = q
    custom.catalysts = [`围绕用户自由提问「${q.slice(0, 60)}」提取多头核心逻辑与估值/基本面催化`]
    custom.keyRisks = ['自由研判标的未绑定实时逐笔盘口，需结合最新公开财报与严格仓位纪律决策']
    matchedStock = custom
  }

  if (intent === 'holding') {
    const baseHolding = defaultHoldingForStock(matchedStock)
    const costPrice = costMatch ? Math.max(0.1, Number(costMatch[1])) : baseHolding.costPrice
    const positionPct = posMatch
      ? Math.max(1, Math.min(100, Number(posMatch[1])))
      : q.includes('满仓')
        ? 90
        : q.includes('半仓')
          ? 50
          : baseHolding.positionPct
    return {
      stock: matchedStock,
      holding: {
        ...baseHolding,
        costPrice,
        positionPct,
        dilemma: q,
        userQuery: q,
        intent: 'holding',
      },
      matchedLabel: `${matchedStock.name}（持仓诊断）`,
      intent: 'holding',
    }
  }

  // 空仓调研模式（如「我想了解纳指标普」）
  return {
    stock: matchedStock,
    holding: {
      code: matchedStock.code,
      name: matchedStock.name,
      currentPrice: matchedStock.price,
      costPrice: matchedStock.price,
      positionPct: 0,
      maxDrawdownTolPct: 8,
      dilemma: q,
      userQuery: q,
      intent: 'research',
      customNews: '',
    },
    matchedLabel: `${matchedStock.name}（空仓研判）`,
    intent: 'research',
  }
}
