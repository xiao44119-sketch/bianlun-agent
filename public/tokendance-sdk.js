// 应用在页面里引入这个文件后，用 window.tokendance 调用 TokenDance 网关。
// 平台模型请求由宿主页带上用户的 Key，费用记在该用户账户下。应用自有后端使用浏览器原生 fetch。
//
// tokendance.fetch 接受浏览器的 Request 参数，宿主页校验网关地址并附加访客授权。
(() => {
  'use strict';
  const platform = new URL(document.currentScript.src).origin;
  const gateway = platform + '/gateway';
  const pending = new Map();
  let seq = 0;

  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || event.origin !== platform) return;
    const reply = event.data;
    const call = reply && reply.tokendance === 1 && pending.get(reply.id);
    if (!call) return;
    if (reply.type === 'response' || reply.type === 'chunk') {
      if (call.onPart) call.onPart(reply);
      return;
    }
    pending.delete(reply.id);
    if (reply.type === 'result') {
      call.resolve(reply.value);
    } else {
      const aborted = reply.code === 'aborted';
      call.reject(aborted ? new DOMException(reply.message, 'AbortError') : Object.assign(new Error(reply.message), { code: reply.code }));
    }
  });

  // call 向平台页面提一个请求，返回它的编号和结束时兑现的 Promise。onPart 接收结束之前陆续到达的内容。
  function call(method, params, onPart, transfer) {
    const id = 'c' + ++seq;
    const done = new Promise((resolve, reject) => {
      if (window.parent === window) {
        reject(Object.assign(new Error('这个页面要在平台里打开才能使用'), { code: 'no_platform' }));
        return;
      }
      window.parent.postMessage({ tokendance: 1, id, method, params }, platform, transfer || []);
      pending.set(id, { resolve, reject, onPart });
    });
    return { id, done };
  }

  // request 是 tokendance.fetch。路径以 / 开头时相对于网关的根地址，例如 /v1/chat/completions。
  async function request(input, init) {
    const target = typeof input === 'string' && input.startsWith('/') ? gateway + input : input;
    const appPricing = init?.appPricing;
    if (appPricing !== undefined && typeof appPricing !== 'boolean') throw new TypeError('appPricing 必须为布尔值');
    const req = new Request(target, init);
    const signal = req.signal;
    if (signal.aborted) throw signal.reason;
    // 授权或确认价格后需要重发。文件可直接复用，其余请求体读成可转交的字节，读取期间也能取消。
    let body = null;
    if (req.body) {
      body = init?.body instanceof Blob
        ? init.body
        : await new Response(req.body.pipeThrough(new TransformStream(), { signal })).arrayBuffer();
    }
    if (signal.aborted) throw signal.reason;

    return new Promise((resolve, reject) => {
      let stream = null;
      // 本地立即结束等待，宿主页可能还在等授权，不能依赖它的取消回执。
      const cancel = (reason) => {
        const entry = pending.get(id);
        if (!entry) return;
        pending.delete(id);
        entry.reject(reason);
        window.parent.postMessage({ tokendance: 1, id: 'c' + ++seq, method: 'cancel', params: { id } }, platform);
      };
      const abort = () => cancel(signal.reason);
      const { id, done } = call(
        'fetch',
        { url: req.url, method: req.method, headers: [...req.headers], body, appPricing: appPricing === true },
        (part) => {
          if (part.type === 'chunk') {
            stream?.enqueue(new Uint8Array(part.data));
            return;
          }
          const empty = req.method === 'HEAD' || [101, 204, 205, 304].includes(part.status); // 这几种状态不允许带正文
          const content = empty ? null : new ReadableStream({ start: (controller) => (stream = controller), cancel });
          resolve(new Response(content, { status: part.status, statusText: part.statusText, headers: part.headers }));
        },
        body && !(body instanceof Blob) ? [body] : [],
      );
      // 响应头到达之前失败算请求失败；之后失败则让正在读正文的一方收到错误。
      signal.addEventListener('abort', abort, { once: true });
      done.then(
        () => {
          signal.removeEventListener('abort', abort);
          stream?.close();
        },
        (err) => {
          signal.removeEventListener('abort', abort);
          if (stream) stream.error(err);
          else reject(err);
        },
      );
    });
  }

  window.tokendance = {
    gateway, // 网关的根地址，给官方 SDK 配 baseURL 用，例如 tokendance.gateway + '/v1'
    fetch: request,
    // 请平台向用户展示一个外部链接，用户点了才在新标签页打开。应用自己打不开新窗口。
    open: (url) => call('open', { url }).done,
  };
})();
