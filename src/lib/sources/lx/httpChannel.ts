/**
 * 所有脚本的请求共用一条长连接收结果，提交请求只占一瞬间。
 * 浏览器对同一站点最多同时开 6 条连接，脚本一首歌就会分好几批问十几台服务器；
 * 各占各的会把连接占满，连已经拿到的音频都要排队。
 */
import type { LxHttpRequest, LxHttpResponse, LxRelayCommand, LxRelayLine } from "./protocol";
import { LX_MAX_BATCH } from "./protocol";

const ENDPOINT = "/api/sources/lx/request";
const BATCH_WINDOW_MS = 8;
const IDLE_CLOSE_MS = 60_000;

interface Waiting {
  resolve: (response: LxHttpResponse) => void;
  reject: (error: Error) => void;
}

const toError = (error: unknown): Error =>
  error instanceof Error ? error : new Error(String(error));

class LxHttpChannel {
  closed = false;
  private readonly id = crypto.randomUUID();
  private readonly waiting = new Map<number, Waiting>();
  private readonly controller = new AbortController();
  private readonly opened: Promise<void>;
  private markOpened!: () => void;
  private markFailed!: (error: Error) => void;
  private sequence = 0;
  private outbox: Required<Omit<LxRelayCommand, "channel">> = { requests: [], cancel: [] };
  private flushTimer: ReturnType<typeof setTimeout> | undefined;
  private idleTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.opened = new Promise((resolve, reject) => {
      this.markOpened = resolve;
      this.markFailed = reject;
    });
    this.opened.catch(() => {});
    this.listen().catch((error) => this.close(toError(error)));
  }

  private async listen(): Promise<void> {
    const response = await fetch(`${ENDPOINT}?channel=${this.id}`, {
      credentials: "omit",
      signal: this.controller.signal,
    });
    if (!response.ok || !response.body) throw new Error(`中转返回 ${response.status}`);
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let rest = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) throw new Error("中转连接断了");
      const lines = (rest + value).split("\n");
      rest = lines.pop() ?? "";
      for (const line of lines) this.receive(JSON.parse(line) as LxRelayLine);
    }
  }

  private receive(line: LxRelayLine): void {
    // 第一行是「接通了」，编号为 0
    if (line.id === 0) return this.markOpened();
    const item = this.waiting.get(line.id);
    this.settle(line.id);
    if (line.response) item?.resolve(line.response);
    else item?.reject(new Error(line.error || "请求失败"));
  }

  private settle(id: number): void {
    this.waiting.delete(id);
    if (this.waiting.size > 0 || this.closed) return;
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => this.close(new Error("空闲关闭")), IDLE_CLOSE_MS);
  }

  private scheduleFlush(): void {
    if (this.outbox.requests.length >= LX_MAX_BATCH) void this.flush();
    else this.flushTimer ??= setTimeout(() => void this.flush(), BATCH_WINDOW_MS);
  }

  private async flush(): Promise<void> {
    clearTimeout(this.flushTimer);
    this.flushTimer = undefined;
    const { requests, cancel } = this.outbox;
    this.outbox = { requests: [], cancel: [] };
    if (requests.length === 0 && cancel.length === 0) return;
    try {
      await this.opened;
      const response = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "omit",
        body: JSON.stringify({ channel: this.id, requests, cancel } satisfies LxRelayCommand),
        signal: this.controller.signal,
      });
      if (!response.ok) throw new Error(`中转返回 ${response.status}`);
    } catch (error) {
      // 通道已经不认识了（例如服务重启过），整条作废，下次请求会新开一条
      this.close(toError(error));
    }
  }

  send(request: LxHttpRequest, signal: AbortSignal): Promise<LxHttpResponse> {
    clearTimeout(this.idleTimer);
    return new Promise((resolve, reject) => {
      const id = ++this.sequence;
      const onAbort = () => {
        if (!this.waiting.has(id)) return;
        this.settle(id);
        const unsent = this.outbox.requests.findIndex((item) => item.id === id);
        if (unsent >= 0) this.outbox.requests.splice(unsent, 1);
        else {
          this.outbox.cancel.push(id);
          this.scheduleFlush();
        }
        reject(new DOMException("Aborted", "AbortError"));
      };
      signal.addEventListener("abort", onAbort, { once: true });
      const done = () => signal.removeEventListener("abort", onAbort);
      this.waiting.set(id, {
        resolve: (response) => {
          done();
          resolve(response);
        },
        reject: (error) => {
          done();
          reject(error);
        },
      });
      this.outbox.requests.push({ id, request });
      this.scheduleFlush();
    });
  }

  close(reason: Error): void {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.idleTimer);
    clearTimeout(this.flushTimer);
    this.markFailed(reason);
    this.controller.abort();
    [...this.waiting.values()].forEach((item) => item.reject(reason));
    this.waiting.clear();
  }
}

let channel: LxHttpChannel | null = null;

export function relayLxHttp(request: LxHttpRequest, signal: AbortSignal): Promise<LxHttpResponse> {
  if (signal.aborted) return Promise.reject(new DOMException("Aborted", "AbortError"));
  if (!channel || channel.closed) channel = new LxHttpChannel();
  return channel.send(request, signal);
}
