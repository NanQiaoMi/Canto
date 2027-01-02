/**
 * 一个洛雪脚本的运行现场：给它一套完整的 lx 接口，等它报到（inited），再把取链接请求转给它。
 * 不碰线程和网络，方便单独测试；线程在 lxScript.worker.ts，网络由 sendHttp 注入。
 */
import { Buffer } from "buffer";
import type { LxUtils } from "./lxUtils";
import type {
  LxActionRequest,
  LxHttpRequest,
  LxHttpResponse,
  LxScriptInfo,
  LxSessionInfo,
  LxSources,
} from "./protocol";

const EVENT_NAMES = {
  request: "request",
  inited: "inited",
  updateAlert: "updateAlert",
} as const;
const MAX_HTTP_TIMEOUT_MS = 60_000;
/** 只登记了处理函数、一直没报到的旧脚本，等这么久就按「没声明范围」处理 */
const SILENT_SCRIPT_GRACE_MS = 3_000;

export type SendHttp = (request: LxHttpRequest) => {
  response: Promise<LxHttpResponse>;
  cancel: () => void;
};

export interface LxSession {
  ready: Promise<LxSessionInfo>;
  callAction: (payload: LxActionRequest) => Promise<unknown>;
  callExport: (name: string, args: unknown[]) => Promise<unknown>;
}

interface LxRequestOptions {
  method?: string;
  timeout?: number;
  headers?: Record<string, unknown>;
  body?: unknown;
  form?: Record<string, unknown>;
  formData?: Record<string, unknown>;
}
type LxRequestCallback = (error: Error | null, response: unknown, body: unknown) => void;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

export function toErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message || error.name;
  if (isObject(error) && typeof error.message === "string") return error.message;
  return String(error);
}

function encodeForm(form: Record<string, unknown>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(form)) {
    params.append(key, isObject(value) ? JSON.stringify(value) : String(value ?? ""));
  }
  return params.toString();
}

/** 把脚本给的请求选项整理成一次确定的 HTTP 请求 */
export function buildHttpRequest(url: string, options: LxRequestOptions = {}): LxHttpRequest {
  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(options.headers ?? {})) {
    if (value !== undefined && value !== null) headers[key] = String(value);
  }
  const setType = (type: string) => {
    if (!Object.keys(headers).some((key) => key.toLowerCase() === "content-type")) {
      headers["Content-Type"] = type;
    }
  };

  let body: Buffer | null = null;
  if (options.body !== undefined && options.body !== null && options.body !== "") {
    const raw = options.body;
    if (typeof raw === "string") {
      setType("application/x-www-form-urlencoded");
      body = Buffer.from(raw, "utf8");
    } else if (raw instanceof Uint8Array || raw instanceof ArrayBuffer) {
      body = Buffer.from(raw as Uint8Array);
    } else {
      setType("application/json");
      body = Buffer.from(JSON.stringify(raw), "utf8");
    }
  } else if (options.form) {
    setType("application/x-www-form-urlencoded");
    body = Buffer.from(encodeForm(options.form), "utf8");
  } else if (options.formData) {
    const boundary = `----canto${Math.random().toString(36).slice(2)}`;
    headers["Content-Type"] = `multipart/form-data; boundary=${boundary}`;
    const parts = Object.entries(options.formData).map(
      ([key, value]) =>
        `--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${String(value)}\r\n`
    );
    body = Buffer.from(`${parts.join("")}--${boundary}--\r\n`, "utf8");
  }

  const timeout =
    typeof options.timeout === "number" && options.timeout > 0
      ? Math.min(options.timeout, MAX_HTTP_TIMEOUT_MS)
      : MAX_HTTP_TIMEOUT_MS;
  return {
    url: String(url),
    method: String(options.method || "get").toUpperCase(),
    headers,
    body: body ? body.toString("base64") : null,
    timeout,
  };
}

function normalizeSources(value: unknown): LxSources | null {
  if (!isObject(value)) return null;
  const sources: LxSources = {};
  for (const [key, raw] of Object.entries(value)) {
    if (!isObject(raw)) continue;
    const list = (input: unknown) => (Array.isArray(input) ? input.map(String) : []);
    sources[key] = {
      name: typeof raw.name === "string" ? raw.name : undefined,
      type: typeof raw.type === "string" ? raw.type : undefined,
      actions: list(raw.actions),
      qualitys: list(raw.qualitys),
    };
  }
  return Object.keys(sources).length > 0 ? sources : null;
}

export function startLxSession(
  code: string,
  info: LxScriptInfo,
  sendHttp: SendHttp,
  utils: LxUtils,
  onAlert: (text: string) => void = () => {},
  scope: Record<string, unknown> = globalThis as unknown as Record<string, unknown>
): LxSession {
  let requestHandler: ((payload: LxActionRequest) => unknown) | null = null;
  let settled = false;
  let resolveReady!: (value: LxSessionInfo) => void;
  let rejectReady!: (reason: Error) => void;
  const ready = new Promise<LxSessionInfo>((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });
  const moduleObject: { exports: Record<string, unknown> } = { exports: {} };

  const finish = (sources: LxSources | null) => {
    if (settled) return;
    settled = true;
    resolveReady({
      sources,
      hasRequestHandler: requestHandler !== null,
      exportNames: Object.keys(moduleObject.exports ?? {}).filter(
        (name) => typeof moduleObject.exports[name] === "function"
      ),
    });
  };
  const fail = (message: string) => {
    if (settled) return;
    settled = true;
    rejectReady(new Error(message));
  };

  const lx = {
    EVENT_NAMES,
    env: "desktop",
    version: "2.0.0",
    currentScriptInfo: info,
    utils,
    on: (event: string, handler: (payload: LxActionRequest) => unknown): Promise<void> => {
      if (event !== EVENT_NAMES.request) {
        return Promise.reject(new Error(`The event is not supported: ${event}`));
      }
      requestHandler = handler;
      return Promise.resolve();
    },
    send: (event: string, data: unknown): Promise<void> => {
      if (event === EVENT_NAMES.inited) {
        const payload = isObject(data) ? data : {};
        if (payload.status === false) {
          fail(String(payload.message || "脚本说自己没准备好"));
        } else {
          // 有的脚本先报到、下一行才登记处理函数，让它把这一轮跑完
          setTimeout(() => finish(normalizeSources(payload.sources)), 0);
        }
        return Promise.resolve();
      }
      // 更新提醒是作者写给人看的公告，不影响使用
      if (event === EVENT_NAMES.updateAlert) {
        if (isObject(data) && data.log) onAlert(String(data.log).slice(0, 1024));
        return Promise.resolve();
      }
      return Promise.reject(new Error(`Unknown event name: ${event}`));
    },
    request: (
      url: string,
      optionsOrCallback: LxRequestOptions | LxRequestCallback,
      maybeCallback?: LxRequestCallback
    ): (() => void) => {
      const callback =
        typeof optionsOrCallback === "function" ? optionsOrCallback : (maybeCallback ?? (() => {}));
      const options = typeof optionsOrCallback === "function" ? {} : (optionsOrCallback ?? {});
      let cancelled = false;
      let cancel = () => {};
      try {
        const task = sendHttp(buildHttpRequest(url, options));
        cancel = task.cancel;
        task.response.then(
          (response) => {
            if (cancelled) return;
            const raw = Buffer.from(response.body, "base64");
            let body: unknown = raw.toString("utf8");
            try {
              body = JSON.parse(body as string);
            } catch {
              // 不是 JSON 就按文字给脚本
            }
            const { statusCode, statusMessage, headers } = response;
            callback(
              null,
              { statusCode, statusMessage, headers, bytes: raw.length, raw, body },
              body
            );
          },
          (error) => {
            if (!cancelled) callback(new Error(toErrorMessage(error)), null, null);
          }
        );
      } catch (error) {
        setTimeout(() => callback(new Error(toErrorMessage(error)), null, null), 0);
      }
      return () => {
        cancelled = true;
        cancel();
      };
    },
  };

  scope.lx = lx;
  try {
    // module.exports 是本应用早期支持的写法；洛雪脚本里没有 module，
    // 给了反而会让脚本自带的库误以为跑在 Node 里。
    const usesExports = /\bmodule\.exports\b/.test(code) && !/\blx\s*[.[]/.test(code);
    const run = new Function("module", "exports", `${code}\n`);
    run.call(
      scope,
      usesExports ? moduleObject : undefined,
      usesExports ? moduleObject.exports : undefined
    );
    if (usesExports) finish(null);
    else {
      setTimeout(() => {
        if (requestHandler) finish(null);
      }, SILENT_SCRIPT_GRACE_MS);
    }
  } catch (error) {
    fail(toErrorMessage(error));
  }

  return {
    ready,
    callAction: async (payload) => {
      if (!requestHandler) throw new Error("脚本没有登记取链接的方法");
      return requestHandler.call(lx, payload);
    },
    callExport: async (name, args) => {
      const method = moduleObject.exports[name];
      if (typeof method !== "function") throw new Error(`脚本没有 ${name} 方法`);
      return method.apply(moduleObject.exports, args);
    },
  };
}
