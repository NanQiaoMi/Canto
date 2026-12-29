/**
 * 页面这一侧：管理每个洛雪脚本的后台线程，并替脚本把网络请求交给服务端中转。
 */
import { createAudioWorker } from "@/lib/audio/workerCapabilities";
import { relayLxHttp } from "./httpChannel";
import { parseLxScriptMeta } from "./scriptMeta";
import type {
  LxActionRequest,
  LxHostMessage,
  LxHttpRequest,
  LxSessionInfo,
  LxWorkerMessage,
} from "./protocol";

const LOAD_TIMEOUT_MS = 12_000;
const MAX_LIVE_SCRIPTS = 12;

export class LxScriptHost {
  readonly ready: Promise<LxSessionInfo>;
  lastUsed = Date.now();
  /** 脚本作者发的更新提醒 */
  updateNotice = "";
  private readonly worker: Worker;
  private readonly calls = new Map<
    number,
    { resolve: (value: unknown) => void; reject: (error: Error) => void }
  >();
  private readonly requests = new Map<number, AbortController>();
  private sequence = 0;
  private lastMessageAt = 0;
  private closed = false;
  /** 至少完成过一次取链；在那之前没有等待者的请求是脚本在做启动准备 */
  private settledOnce = false;
  private rejectReady: (error: Error) => void = () => {};

  constructor(
    readonly code: string,
    private readonly onClose: (host: LxScriptHost) => void
  ) {
    const worker = createAudioWorker(
      () => new Worker(new URL("./lxScript.worker.ts", import.meta.url))
    );
    if (!worker) throw new Error("这个浏览器不支持后台线程，用不了洛雪脚本");
    this.worker = worker;
    this.ready = new Promise<LxSessionInfo>((resolve, reject) => {
      const timer = setTimeout(() => this.close("脚本一直没有准备好"), LOAD_TIMEOUT_MS);
      this.rejectReady = (error) => {
        clearTimeout(timer);
        reject(error);
      };
      worker.onmessage = (event: MessageEvent<LxWorkerMessage>) => {
        const message = event.data;
        this.lastMessageAt = Date.now();
        if (message.type === "ready") {
          clearTimeout(timer);
          resolve(message.info);
        } else if (message.type === "load-error") {
          this.close(message.message);
        } else if (message.type === "result") {
          const call = this.calls.get(message.id);
          this.calls.delete(message.id);
          if (message.ok) call?.resolve(message.value);
          else call?.reject(new Error(message.error || "脚本没有说明原因"));
        } else if (message.type === "alert") {
          this.updateNotice = message.text;
        } else if (message.type === "http") {
          void this.relay(message.id, message.request);
        } else {
          this.requests.get(message.id)?.abort();
        }
      };
      worker.onerror = (event) => this.close(event.message || "脚本运行出错");
    });
    // 没有人在等时也不要冒出「未处理的拒绝」
    this.ready.catch(() => {});
    this.post({
      type: "load",
      code,
      info: { ...parseLxScriptMeta(code), rawScript: code },
    });
  }

  private post(message: LxHostMessage): void {
    if (!this.closed) this.worker.postMessage(message);
  }

  /** 没有人在等这个脚本了：它还没回来的请求全部取消，把路让给别的脚本和音频 */
  private dropStrayRequests(): void {
    if (this.calls.size > 0) return;
    this.settledOnce = true;
    this.requests.forEach((controller) => controller.abort());
  }

  private async relay(id: number, request: LxHttpRequest): Promise<void> {
    if (this.settledOnce && this.calls.size === 0) {
      // 脚本还在按自己的备用名单往下试，但已经没人要结果了
      this.post({ type: "http-result", id, error: "已取消" });
      return;
    }
    const controller = new AbortController();
    this.requests.set(id, controller);
    try {
      const response = await relayLxHttp(request, controller.signal);
      this.post({ type: "http-result", id, response });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.post({ type: "http-result", id, error: message });
    } finally {
      this.requests.delete(id);
    }
  }

  private async call(
    build: (id: number) => LxHostMessage,
    timeoutMs: number,
    signal?: AbortSignal
  ): Promise<unknown> {
    this.lastUsed = Date.now();
    await this.ready;
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    const id = ++this.sequence;
    const startedAt = Date.now();
    return new Promise<unknown>((resolve, reject) => {
      const onAbort = () => settle(() => reject(new DOMException("Aborted", "AbortError")));
      const timer = setTimeout(() => {
        settle(() => reject(new Error("等太久了，没有回应")));
        // 整段时间里一条消息都没发过，多半是脚本卡在死循环里，收掉线程，下次重新加载
        if (this.lastMessageAt < startedAt) this.close("脚本没有反应");
      }, timeoutMs);
      const settle = (action: () => void) => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", onAbort);
        this.calls.delete(id);
        action();
        this.dropStrayRequests();
      };
      signal?.addEventListener("abort", onAbort, { once: true });
      this.calls.set(id, {
        resolve: (value) => settle(() => resolve(value)),
        reject: (error) => settle(() => reject(error)),
      });
      this.post(build(id));
    });
  }

  callAction(payload: LxActionRequest, timeoutMs: number, signal?: AbortSignal): Promise<unknown> {
    return this.call((id) => ({ type: "action", id, payload }), timeoutMs, signal);
  }

  callExport(name: string, args: unknown[], timeoutMs: number): Promise<unknown> {
    return this.call((id) => ({ type: "export", id, name, args }), timeoutMs);
  }

  close(reason = "脚本已停下"): void {
    if (this.closed) return;
    this.closed = true;
    this.worker.terminate();
    const error = new Error(reason);
    this.rejectReady(error);
    this.requests.forEach((controller) => controller.abort());
    [...this.calls.values()].forEach((call) => call.reject(error));
    this.calls.clear();
    this.onClose(this);
  }
}

const hosts = new Map<string, LxScriptHost>();

/** 同一个脚本复用同一条线程；内容变了就换新的。 */
export function getLxScriptHost(key: string, code: string): LxScriptHost {
  const current = hosts.get(key);
  if (current?.code === code) return current;
  current?.close();
  if (hosts.size >= MAX_LIVE_SCRIPTS) {
    [...hosts.values()].sort((a, b) => a.lastUsed - b.lastUsed)[0]?.close();
  }
  const host = new LxScriptHost(code, (closed) => {
    if (hosts.get(key) === closed) hosts.delete(key);
  });
  hosts.set(key, host);
  return host;
}

export function closeLxScriptHost(key: string): void {
  hosts.get(key)?.close();
}
