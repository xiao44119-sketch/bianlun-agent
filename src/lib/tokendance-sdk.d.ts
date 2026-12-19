/** 托管页由 /hosting/v1/sdk.js 提供，无需额外引入运行库。 */
interface TokenDanceRequestInit extends RequestInit {
  /** 开启后按应用已发布的价格调用，首次使用或调价由平台引导确认。 */
  appPricing?: boolean
}

interface TokenDanceSDK {
  /** 当前站点的 Gateway 地址，兼容客户端的 baseURL 可设为 tokendance.gateway + '/v1'。 */
  readonly gateway: string
  /**
   * 传入以 / 开头的接口路径或当前 Gateway 的完整 URL。平台负责授权、补充密钥和价格确认。
   * HTTP 错误仍返回 Response，请检查 ok。取消时使用 signal.reason，访客取消授权时 code 为 cancelled。
   */
  fetch(input: RequestInfo | URL, init?: TokenDanceRequestInit): Promise<Response>
  /** true 表示已展示外链确认弹窗。已有弹窗或刚取消外链时返回 false。 */
  open(url: string): Promise<boolean>
}

declare const tokendance: TokenDanceSDK
interface Window {
  readonly tokendance: TokenDanceSDK
}
