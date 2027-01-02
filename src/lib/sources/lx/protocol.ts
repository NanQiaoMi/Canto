/**
 * 洛雪（LX Music）自定义源在页面、后台线程和服务端中转之间传递的数据形状。
 * 平台与音质的写法以洛雪桌面版的自定义源接口为准。
 */
export type LxPlatform = "kw" | "kg" | "tx" | "wy" | "mg";
export type LxQuality = "128k" | "320k" | "flac" | "flac24bit";

export const LX_PLATFORMS: readonly LxPlatform[] = ["wy", "tx", "kw", "kg", "mg"];
/** 从低到高 */
export const LX_QUALITIES: readonly LxQuality[] = ["128k", "320k", "flac", "flac24bit"];

export const LX_PLATFORM_LABELS: Record<LxPlatform, string> = {
  wy: "网易云",
  tx: "QQ 音乐",
  kw: "酷我",
  kg: "酷狗",
  mg: "咪咕",
};

export interface LxScriptInfo {
  name: string;
  description: string;
  version: string;
  author: string;
  homepage: string;
  rawScript: string;
}

/** 脚本自己声明的能力：每个平台支持哪些动作、哪些音质 */
export interface LxSourceDeclaration {
  name?: string;
  type?: string;
  actions: string[];
  qualitys: string[];
}
export type LxSources = Record<string, LxSourceDeclaration>;

export interface LxSessionInfo {
  /** null 表示脚本没有声明支持范围（早期写法），由调用方自行尝试 */
  sources: LxSources | null;
  hasRequestHandler: boolean;
  exportNames: string[];
}

/** 脚本发出的网络请求，交给服务端中转 */
export interface LxHttpRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  /** base64；没有请求体时为 null */
  body: string | null;
  timeout: number;
}

export interface LxHttpResponse {
  statusCode: number;
  statusMessage: string;
  headers: Record<string, string | string[]>;
  /** base64 */
  body: string;
}

/** 一次最多提交几个请求 */
export const LX_MAX_BATCH = 40;

/** 页面发给中转：在某条通道上开始或取消一些请求 */
export interface LxRelayCommand {
  channel: string;
  requests: { id: number; request: LxHttpRequest }[];
  cancel: number[];
}

/** 中转从通道写回来的一行，每完成一个请求写一行 */
export interface LxRelayLine {
  id: number;
  response?: LxHttpResponse;
  error?: string;
}

export interface LxActionRequest {
  source: string;
  action: string;
  info: unknown;
}

export type LxHostMessage =
  | { type: "load"; code: string; info: LxScriptInfo }
  | { type: "action"; id: number; payload: LxActionRequest }
  | { type: "export"; id: number; name: string; args: unknown[] }
  | { type: "http-result"; id: number; response?: LxHttpResponse; error?: string };

export type LxWorkerMessage =
  | { type: "ready"; info: LxSessionInfo }
  | { type: "load-error"; message: string }
  | { type: "result"; id: number; ok: boolean; value?: unknown; error?: string }
  | { type: "alert"; text: string }
  | { type: "http"; id: number; request: LxHttpRequest }
  | { type: "http-cancel"; id: number };
