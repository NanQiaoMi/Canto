/**
 * 洛雪脚本专用的后台线程，一个脚本一条。
 * 第三方脚本不能碰本站的登录信息和曲库：先拿走线程里的网络、存储和通信能力，
 * 再运行脚本；它要联网只能走 lx.request，由页面转给 /api/sources/lx/request。
 */
import { loadLxUtils } from "./lxUtils";
import { startLxSession, toErrorMessage, type LxSession, type SendHttp } from "./session";
import type { LxHostMessage, LxHttpResponse, LxScriptInfo, LxWorkerMessage } from "./protocol";

const scope = globalThis as unknown as Record<string, unknown> & {
  addEventListener: (type: "message", listener: (event: MessageEvent) => void) => void;
};
const post = (
  globalThis as unknown as { postMessage: (message: LxWorkerMessage) => void }
).postMessage.bind(globalThis);
const listen = scope.addEventListener.bind(globalThis);

const REMOVED_GLOBALS = [
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "WebSocketStream",
  "WebTransport",
  "EventSource",
  "indexedDB",
  "caches",
  "cookieStore",
  "BroadcastChannel",
  "Worker",
  "SharedWorker",
  "importScripts",
  "postMessage",
  "Notification",
  "FileSystemHandle",
];

function removeGlobal(target: object, name: string): void {
  for (let owner: object | null = target; owner; owner = Object.getPrototypeOf(owner)) {
    if (!Object.prototype.hasOwnProperty.call(owner, name)) continue;
    try {
      delete (owner as Record<string, unknown>)[name];
    } catch {
      // 删不掉的由下面的覆盖兜底
    }
  }
  try {
    Object.defineProperty(target, name, { value: undefined, writable: false, configurable: false });
  } catch {
    // 已经是只读的 undefined
  }
}

const pendingHttp = new Map<
  number,
  { resolve: (response: LxHttpResponse) => void; reject: (error: Error) => void }
>();
let httpSequence = 0;
let session: LxSession | null = null;

const sendHttp: SendHttp = (request) => {
  const id = ++httpSequence;
  const response = new Promise<LxHttpResponse>((resolve, reject) => {
    pendingHttp.set(id, { resolve, reject });
  });
  post({ type: "http", id, request });
  return {
    response,
    cancel: () => {
      if (pendingHttp.delete(id)) post({ type: "http-cancel", id });
    },
  };
};

/** 脚本可能返回带函数或循环引用的对象，过一遍 JSON 才能安全传回页面 */
const toPlain = (value: unknown): unknown =>
  value === undefined ? undefined : JSON.parse(JSON.stringify(value));

function reply(id: number, task: Promise<unknown>): void {
  task.then(
    (value) => post({ type: "result", id, ok: true, value: toPlain(value) }),
    (error) => post({ type: "result", id, ok: false, error: toErrorMessage(error) })
  );
}

async function load(code: string, info: LxScriptInfo): Promise<void> {
  try {
    // 加密库要先取回来，下面这一步之后线程就不能自己联网了
    const utils = await loadLxUtils();
    for (const name of REMOVED_GLOBALS) removeGlobal(globalThis, name);
    const nav = (globalThis as { navigator?: object }).navigator;
    if (nav) for (const name of ["storage", "locks", "serviceWorker"]) removeGlobal(nav, name);
    // 洛雪桌面版在隐藏窗口里跑脚本，不少脚本会写 window.xxx
    scope.window = globalThis;
    session = startLxSession(code, info, sendHttp, utils, (text) => post({ type: "alert", text }));
    post({ type: "ready", info: await session.ready });
  } catch (error) {
    post({ type: "load-error", message: toErrorMessage(error) });
  }
}

listen("message", (event) => {
  const message = event.data as LxHostMessage;
  if (message.type === "load") {
    void load(message.code, message.info);
  } else if (message.type === "http-result") {
    const pending = pendingHttp.get(message.id);
    pendingHttp.delete(message.id);
    if (message.response) pending?.resolve(message.response);
    else pending?.reject(new Error(message.error || "请求失败"));
  } else if (session) {
    reply(
      message.id,
      message.type === "action"
        ? session.callAction(message.payload)
        : session.callExport(message.name, message.args)
    );
  }
});
