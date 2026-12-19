# TokenPay 3 项必做与加分项核对清单

核对依据：TokenDance 官方接入文档（`https://tokendance.space/docs/ai-integration.md`、`https://tokendance.space/docs/api-key-oauth.md`、`https://tokendance.space/docs/app-attribution.md`）与托管 SDK（`https://tokendance.space/hosting/v1/sdk.js`）。

- **绑定应用名称**：`c`
- **唯一归因 APP URL**：`https://tokendance.space/apps/01MA657SZZ0HA2ZH0X05TFC4X1`

## 一、3 项必做核对（代码层面全部已落地）

| # | 必做项 | 平台文档依据 | 本仓库实际实现（双模支持） | 状态 |
|---|---|---|---|---|
| 1 | **OAuth 授权获取 Key** | 托管环境由宿主页代持并引导授权；独立/本地页面通过 S256 PKCE OAuth 回调换取 Key | ① 托管模式：`index.html` 加载官方 `https://tokendance.space/hosting/v1/sdk.js`，通过 `window.tokendance.fetch('/v1/chat/completions')` 自动触发访客授权；② 独立/本地模式：`src/lib/tokendance.ts` 实现标准 S256 PKCE `startOAuthLogin()` + `handleOAuthCallback()`（`/portal/api/v1/auth/keys`），密钥**仅驻留运行内存**，绝不写 `localStorage` | ✅ |
| 2 | **请求携带唯一 APP URL 归因** | OAuth 创建 Key 传 `app_url`，模型请求携带 `X-App-URL` 请求头（或在托管宿主页自动附加） | ① 托管模式由宿主页按发布应用自动归因；② 独立直连模式在 OAuth 授权 URL 传入 `app_url` 且每次 `/gateway/v1/chat/completions` 请求显式携带 `X-App-URL: https://tokendance.space/apps/01MA657SZZ0HA2ZH0X05TFC4X1`（并支持在 `TokenPayModal` 内热修改） | ✅ |
| 3 | **余额不足充值并无损重试** | 识别 `TokenDance-Recovery-Action`（`top_up_balance` / `reauthorize_api_key` / `api_key_quota`）并引导恢复后重试 | `ensureOk()` + `classify()` 完整识别三分支 `TokenDance-Recovery-Action` 响应头；`DebateBoard.tsx` 报错卡片展示「前往 TokenDance 充值 ↗ / 一键连接 TokenPay 钱包 (PKCE)」及「**从第 N 步断点续跑**」，已完成席位直接复用绝不重复扣费 | ✅ |

## 二、加分项与稳定性增强

- **查询实时余额 & 兑换码核销**：`TokenPayModal.tsx` 集成 `/portal/api/v1/user/balance`（按 `1,000,000 = ¥1` 展示可用余额与已消耗）及 `/portal/api/v1/redemption/redeem` 兑换码核销入口。
- **多通道模型与深度思考防空兜底**：支持 `deepseek-flash-latest`、`deepseek-v4.1-flash`、`deepseek-v4-flash-0731`、`qwen3.8-flash` 切换；内置非 SSE JSON 自动解析、思考模型 `max_tokens` 充足上限（1000–1800）及空流自动非流式回退（`tests/tokendance.test.ts` 5 项专项单测覆盖）。
- **应用定价开关（`APP_PRICING`）**：当前应用未开通应用定价白名单，按官方要求保持 `APP_PRICING = false` 不传应用定价请求头。

## 三、上线最终确认步骤（需本人登录后操作）

1. 登录 TokenDance 后台，将本仓库最新打包的 `tokendance-deploy-bianlun.zip` 上传并发布到绑定应用 `https://tokendance.space/apps/01MA657SZZ0HA2ZH0X05TFC4X1`。
2. 直接打开上述正式托管链接，完成 1 次真实 5 步辩论调用，并在 TokenDance 后台确认「真实归因调用量」已记录到账。
