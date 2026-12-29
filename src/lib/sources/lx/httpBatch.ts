/**
 * 把同一瞬间的脚本请求合成一次中转。
 * 浏览器对同一站点最多同时开 6 条连接，脚本又习惯一口气问好几台服务器；
 * 一个请求占一条连接会排队，排到脚本自己判定超时。合并后只占一条，谁先回来先交给谁。
 */
import type { LxHttpRequest, LxHttpResponse, LxRelayLine } from "./protocol";
import { LX_MAX_BATCH } from "./protocol";

const BATCH_WINDOW_MS = 12;

interface Waiting {
  request: LxHttpRequest;
  signal: AbortSignal;
  resolve: (response: LxHttpResponse) => void;
  reject: (error: Error) => void;
}

let queue: Waiting[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

function flush(): void {
  clearTimeout(timer);
  timer = undefined;
  const batch = queue.filter((item) => !item.signal.aborted);
  queue = [];
  if (batch.length > 0) void send(batch);
}

async function send(batch: Waiting[]): Promise<void> {
  const left = new Set(batch);
  const controller = new AbortController();
  for (const item of batch) {
    item.signal.addEventListener("abort", () => {
      // 整批都没人要了才断开，免得连累同批的其他请求
      if (left.delete(item) && left.size === 0) controller.abort();
    });
  }
  const deliver = (text: string) => {
    if (!text) return;
    const line = JSON.parse(text) as LxRelayLine;
    const item = batch[line.index];
    if (!item || !left.delete(item)) return;
    if (line.response) item.resolve(line.response);
    else item.reject(new Error(line.error || "请求失败"));
  };
  try {
    const response = await fetch("/api/sources/lx/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "omit",
      body: JSON.stringify({ requests: batch.map((item) => item.request) }),
      signal: controller.signal,
    });
    if (!response.ok || !response.body) throw new Error(`中转返回 ${response.status}`);
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let rest = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const lines = (rest + value).split("\n");
      rest = lines.pop() ?? "";
      lines.forEach(deliver);
    }
    deliver(rest);
    throw new Error("中转提前结束了");
  } catch (error) {
    left.forEach((item) => item.reject(error instanceof Error ? error : new Error(String(error))));
  }
}

export function relayLxHttp(request: LxHttpRequest, signal: AbortSignal): Promise<LxHttpResponse> {
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(new DOMException("Aborted", "AbortError"));
    if (signal.aborted) return onAbort();
    signal.addEventListener("abort", onAbort, { once: true });
    queue.push({ request, signal, resolve, reject });
    if (queue.length >= LX_MAX_BATCH) flush();
    else timer ??= setTimeout(flush, BATCH_WINDOW_MS);
  });
}
