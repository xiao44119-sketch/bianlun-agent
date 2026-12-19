# TokenPay 3 项必做核对清单

核对依据：TokenDance 托管网页 SDK 文档（`https://tokendance.space/application/docs/web-hosting-sdk.md`）与本地 `public/tokendance-sdk.js`。

## 必做项（3 项，全部已落地）

| # | 必做项 | 平台文档依据 | 本仓库实现 | 状态 |
|---|---|---|---|---|
| 1 | **访客授权（OAuth 钱包连接）** | 应用只需 `await tokendance.fetch(...)` 等待一次授权；首次/授权失效由平台引导，授权成功后浏览器通知原页继续 | `checkConnection()`（`/v1/models`）+ `useTokenWallet()` + 顶栏「连接 Token 钱包」按钮，首次模型调用也会触发授权 | ✅ |
| 2 | **APP URL 归因** | 平台自动填写密钥和应用标识；应用需通过平台预览/正式链接打开，APP URL 绑定正确才计归因 | `index.html` 以平台源引入 `tokendance-sdk.js`；`tokendance.fetch` 由平台自动附加应用标识与归因，无需手动处理 | ✅ |
| 3 | **余额不足充值 + 重试** | 账户余额不足：充值后回到应用，点「已充值，继续」重试 | `isRechargeFailure()` 识别余额类错误；辩论/论文错误面板提供「已充值，继续」重试入口，续跑时不重烧已完成步骤 | ✅ |

## 可选项（非必做，已预留）

- **应用价格确认（appPricing）**：默认按平台价格计费；正式版发布收费标准后传 `appPricing: true`。当前 `APP_PRICING = false`，已集中为 `tokendance.ts` 单一开关。

## 结论

3 项必做全部实现并可对照代码核验，无缺失项。后续上线前仍需在平台托管环境做一次端到端实跑（授权、归因、充值重试各触发一次）作为最终确认。
