/**
 * 替洛雪脚本发网络请求（浏览器里受跨域限制，只能由本站服务端代发）。
 * 每一跳都检查地址，不许访问本机和内网；不带用户在本站的任何登录信息。
 */
import {
  ProxyTargetError,
  assertProxyTargetResolvable,
  assertProxyTargetStatic,
  parseProxyTarget,
} from "@/lib/audio/proxyGuard";
import type { LxHttpRequest, LxHttpResponse } from "../protocol";

export const MAX_RELAY_BYTES = 4 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const MAX_TIMEOUT_MS = 60_000;
const METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
/** 由连接本身决定的头，脚本写了也不能照搬 */
const DROPPED_HEADERS = new Set([
  "accept-encoding",
  "connection",
  "content-length",
  "expect",
  "host",
  "keep-alive",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);
const DEFAULT_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

export class LxRelayError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "LxRelayError";
  }
}

export function parseRelayRequest(input: unknown): LxHttpRequest {
  const data = (typeof input === "object" && input !== null ? input : {}) as Partial<LxHttpRequest>;
  const method = String(data.method || "GET").toUpperCase();
  if (typeof data.url !== "string" || !METHODS.has(method)) {
    throw new LxRelayError("请求写得不对", 400);
  }
  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(data.headers ?? {})) {
    if (typeof value !== "string" || DROPPED_HEADERS.has(key.toLowerCase())) continue;
    headers[key] = value;
  }
  const timeout = Number(data.timeout);
  return {
    url: data.url,
    method,
    headers,
    body: typeof data.body === "string" ? data.body : null,
    timeout: timeout > 0 ? Math.min(timeout, MAX_TIMEOUT_MS) : MAX_TIMEOUT_MS,
  };
}

async function readCapped(response: Response): Promise<Buffer> {
  const declared = Number(response.headers.get("content-length"));
  if (declared > MAX_RELAY_BYTES) {
    await response.body?.cancel().catch(() => {});
    throw new LxRelayError("返回的内容太大", 502);
  }
  if (!response.body) return Buffer.alloc(0);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_RELAY_BYTES) {
      await reader.cancel().catch(() => {});
      throw new LxRelayError("返回的内容太大", 502);
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

function describeFailure(error: unknown, signal: AbortSignal): LxRelayError {
  if (error instanceof LxRelayError) return error;
  if (error instanceof ProxyTargetError) {
    return error.reason === "dns-failure"
      ? new LxRelayError("找不到这台服务器", 502)
      : new LxRelayError("这个地址不能访问", error.status);
  }
  if (signal.aborted) return new LxRelayError("服务器一直没有回应", 504);
  const code = (error as { cause?: { code?: string } })?.cause?.code ?? "";
  if (/CERT|SELF_SIGNED|ALTNAME|UNABLE_TO/.test(code)) {
    return new LxRelayError("服务器的安全证书有问题", 502);
  }
  return new LxRelayError("连不上服务器", 502);
}

export async function relayLxRequest(
  request: LxHttpRequest,
  clientSignal?: AbortSignal
): Promise<LxHttpResponse> {
  const timeout = AbortSignal.timeout(request.timeout);
  const signal = clientSignal ? AbortSignal.any([clientSignal, timeout]) : timeout;
  const headers = new Headers({ "User-Agent": DEFAULT_USER_AGENT, Accept: "*/*" });
  try {
    for (const [key, value] of Object.entries(request.headers)) headers.set(key, value);
  } catch {
    throw new LxRelayError("请求头写得不对", 400);
  }

  try {
    let { method } = request;
    let body = request.body && method !== "GET" && method !== "HEAD" ? request.body : null;
    let target = parseProxyTarget(request.url);
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      assertProxyTargetStatic(target);
      await assertProxyTargetResolvable(target);
      const response = await fetch(target, {
        method,
        headers,
        body: body ? new Uint8Array(Buffer.from(body, "base64")) : undefined,
        redirect: "manual",
        cache: "no-store",
        signal,
      });
      const location = REDIRECTS.has(response.status) ? response.headers.get("location") : null;
      if (!location) {
        const responseHeaders: Record<string, string | string[]> = {};
        response.headers.forEach((value, key) => {
          responseHeaders[key] = value;
        });
        const cookies = response.headers.getSetCookie();
        if (cookies.length > 0) responseHeaders["set-cookie"] = cookies;
        return {
          statusCode: response.status,
          statusMessage: response.statusText,
          headers: responseHeaders,
          body: (await readCapped(response)).toString("base64"),
        };
      }
      await response.body?.cancel().catch(() => {});
      const next = parseProxyTarget(location, target);
      if (next.origin !== target.origin) {
        headers.delete("authorization");
        headers.delete("cookie");
      }
      if (response.status === 303 || (method === "POST" && response.status < 303)) {
        method = "GET";
        body = null;
        headers.delete("content-type");
      }
      target = next;
    }
    throw new LxRelayError("跳转次数太多", 502);
  } catch (error) {
    throw describeFailure(error, signal);
  }
}
