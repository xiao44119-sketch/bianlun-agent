# 辩论 Agent · BIANLUN IC（五步持仓投委会）

<p align="center">
  <img src="./public/assets/bianlun-hero.png" alt="辩论 Agent · 黄联辩论 × 投委作战室主视觉" width="100%" />
</p>

> **HackFlows·S1 Agent 赛道（A 组 · 金融投研与企业风控）& TokenPay 专项赛道**  
> 灵感源自发起人曾征战**青岛胶东「黄联（黄海辩论联盟）」**的赛场辩论基因：把“正反立论 → 自由质询 → 主席落槌”的辩论赛制注入散户投研与持仓决策——**纯代码先做量化指标、历史情景统计与仓位风险上限预检**，再由 **5 步异构投委会** 当庭交锋、首席风控官握一票否决权强刹，最终输出「盘前情景行动卡」。

---

## 一、核心特性与重构亮点

| 维度 | 当前落地实现（`bianlun-agent` V2.0） |
| :--- | :--- |
| **一句话自由提问 (`FREE ASK`)** | 首屏输入框直接打字提问（如「我想了解纳指标普」「狗狗币最近怎么样」「中芯国际 96 块仓位 40%」），内置全球指数（纳指/标普/恒生科技/沪深 300）、美股龙头（NVDA/TSLA/AAPL）、A/港股核心标的、黄金及加密资产（BTC/ETH/DOGE）历史特征快照，自动区分**空仓调研**与**持仓诊断**两种模式；未命中内置库时自动生成自由研判标的。 |
| **真实持仓诊断 + 截图解析** | 支持录入任意代码、成本价、实持仓位、最大止损容忍度与核心纠结，并支持粘贴财报/公告原文投喂多空双方；托管/实连环境支持上传券商持仓截图经视觉通道解析并人工确认；45 日走势图直接叠加**个人成本线 / 硬止损红线**（空仓调研自动切换为 20 日支撑/压力线）。 |
| **5 步异构投委会 + 鲜活人设** | 纯代码 0-Token 预检后，压缩重复上下文进入 5 步高密度裁决（同时保留 12 步全员模式可切换）：多头进攻手 & 空头拆台手并行质证 → 交叉质询直撞唯一核心分歧 → 首席风控官审仓位与止损 → 投委会主席输出结构化 JSON 行动卡。 |
| **3D 作战室视觉 + 声效 + 导出** | 融合青岛黄联拉丝香槟金徽章、3D 浮雕玻璃席位、发光角色徽章、桌面端浮空 `VS` 勋章、实时多空拔河天平、程序化 Web Audio 庭审声效与红色 `RISK VETO · 风控强刹` 印章；支持一键导出 **1200×675 高清 PNG 决策卡 / Markdown / JSON 交接包**。 |
| **专题与压测** | 顶部「专题与压测」收纳**宏观专题辩论**（中长期资金入市机制推演）与**多轮一致性压测**（同标的连跑 N 轮检验评级离散度与置信度方差），与主战场清晰隔离。 |
| **官方双模 TokenPay + 防空兜底** | ① 托管模式加载官方 `https://tokendance.space/hosting/v1/sdk.js` 自动授权与归因；② 独立/本地模式实现 S256 PKCE OAuth（密钥仅驻留内存，显式携带 `X-App-URL`），内置余额查询、兑换码核销、`TokenDance-Recovery-Action` 三分支自愈、**从第 N 步断点续跑**，以及面向深度思考模型的 `max_tokens` 保护与流式空回退。 |

---

## 二、5 步异构投委会流水线 & 6 道硬代码风控护栏

```text
  [0-Token 量化层]  MA5/MA20 · 波动率 · 最大回撤 · 支撑/压力 · 凯利安全仓位上限 · T+5/T+20 历史情景统计
         │
         ├──▶ Step 1（并行）：🔥 正方一辩 · 多头进攻手（必须引用 ≥2 个指标/胜率/催化剂）
         ├──▶ Step 2（并行）：🧊 反方一辩 · 空头拆台手（专挑波动率/回撤/估值与仓位脆弱点）
         ▼
         ├──▶ Step 3（串行）：⚡ 自由辩论 · 核心分歧直撞（提炼双方最不可调和的唯一死结）
         ├──▶ Step 4（串行）：🛡️ 首席风控官 · 一票否决席（结合实持仓位与个人止损线表态）
         ▼
         └──▶ Step 5（串行）：⚖️ 投委会主席终审 JSON → 盘前情景行动卡 + T+5/T+20 三情景矩阵
```

### 硬代码风控护栏（不可被模型幻觉绕过，[`src/agent/guardrails.ts`](./src/agent/guardrails.ts)）
1. **`risk-veto`（首席风控一票否决）**：首席风控官给出 `立场：反对`，强制将「买入/增持」封顶降至「持有」并触发红章警示。
2. **`position-cap`（真实持仓超配刹车）**：持仓模式下实持仓位 `%` > 凯利安全上限，强制锁定加仓权限并要求降仓（空仓调研自动跳过，零误报）。
3. **`stop-loss-breach`（个人止损线击穿刹车）**：当前浮亏跌破最大容忍回撤，严禁补仓摊平，强制降档至「减持」并置顶止损警示。
4. **`high-vol-cap`**：年化波动率 `> 45%`，置信度强制封顶 `70%`。
5. **`low-conf-downgrade`**：极端评级（买入/卖出）但置信度 `< 60%`，自动降一档。
6. **`system-note`**：阶段最大回撤 `> 15%`，追加系统级回撤警示。

---

## 三、品牌视觉资产 & AStudio 实据

<p align="center">
  <img src="./public/assets/bianlun-logo.png" alt="辩论 Agent · 黄联辩论徽章 Logo" width="210" />
</p>

- **1:1 品牌徽章 Logo**：[`public/assets/bianlun-logo.png`](./public/assets/bianlun-logo.png)
- **16:9 作战室主视觉 / Gallery 封面**：[`public/assets/bianlun-hero.png`](./public/assets/bianlun-hero.png)
- **AStudio 原生执行记录 & 可复用 Skill**：[`docs/astudio-log/refactor-summary.md`](./docs/astudio-log/refactor-summary.md)、[`.astudio/skills/stock-brief/SKILL.md`](./.astudio/skills/stock-brief/SKILL.md)、[`.astudio/skills/debate-review/SKILL.md`](./.astudio/skills/debate-review/SKILL.md)
- **在线演示 Demo（GitHub Pages HTTPS）**：[`https://xiao44119-sketch.github.io/bianlun-agent/`](https://xiao44119-sketch.github.io/bianlun-agent/)（点右上角 **TokenPay** 一键 PKCE OAuth 授权即可实扣归因）
- **决赛路演动态 Keynote PPT**：[`https://xiao44119-sketch.github.io/bianlun-agent/pitch/`](https://xiao44119-sketch.github.io/bianlun-agent/pitch/)（离线版：[`pitch-deck/index.html`](./pitch-deck/index.html)｜含「2B 法则」吵着学现场互动、`RISK VETO` 红章强刹演示与演讲逐字备注）
- **「辩论通识」与生态对接路线图**：[`docs/DEBATE_LITERACY_ROADMAP.md`](./docs/DEBATE_LITERACY_ROADMAP.md)（小白三句话 → 通识微课程 → 个人词库 → AStudio 金融数据 / Personal Agent & MCP）
- **TokenPay 接入核对清单**：[`docs/tokenpay-checklist.md`](./docs/tokenpay-checklist.md)（绑定唯一 APP URL：`https://tokendance.space/apps/01MA657SZZ0HA2ZH0X05TFC4X1`）

---

## 四、快速运行、单测与 TokenDance 部署

```bash
npm install
npm test           # 32 项单元测试（量化/风控护栏/自由提问/SSE与思考模型容错/5步流水线/导出包）
npm run dev        # 本地开发预览（自动进入离线 SIM 模式，零 Token 消耗；右上角可连 TokenPay 实扣）
npm run build      # tsc -b && vite build，纯净相对路径产物在 dist/
npm run start      # vite preview 预览生产构建
```

- **TokenDance 托管部署**：将 `dist/` 打包上传至 TokenDance 托管应用（`https://tokendance.space/apps/01MA657SZZ0HA2ZH0X05TFC4X1`）即可自动启用 `window.tokendance.fetch('/v1/chat/completions')` 实扣计费、归因统计与余额不足断点续跑。
- **免责声明**：本系统内置行情为历史特征快照（非实时逐笔盘口），量化指标与多智能体辩论结论仅作投资研究与风控纪律辅助，不构成任何投资建议。
