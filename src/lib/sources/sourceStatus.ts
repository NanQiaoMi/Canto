import type { MusicSourceId, SingleSourceConfig } from "@/types/sourceConfig";
import type { LxScriptCheck } from "./lxRunner";

/** ok 能用，bad 连不上，need 还差一步，none 没什么可说的 */
export type StatusTone = "ok" | "bad" | "need" | "none";

export interface SourceStatus {
  tone: StatusTone;
  text: string;
}

/** 界面上叫什么。存着的旧设置里还是以前的名字，所以按编号取，不用存着的 */
export const SOURCE_NAMES: Record<MusicSourceId, string> = {
  netease: "网易云音乐",
  qq: "QQ 音乐",
  kugou: "酷狗音乐",
  kuwo: "酷我音乐",
  qishui: "汽水音乐",
  local: "本地音乐",
  lx_custom: "洛雪脚本",
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** 上次试是好几天前的，说清楚是什么时候的结果 */
function testedWhen(checkedAt: number, now: number): string {
  const days = Math.floor((now - checkedAt) / DAY_MS);
  return checkedAt > 0 && days > 0 ? `，${days} 天前试的` : "";
}

export function platformStatus(
  source: SingleSourceConfig,
  isLoggedIn: boolean,
  isTesting: boolean,
  now: number
): SourceStatus {
  if (source.id === "local") return { tone: "ok", text: "能用，曲库里的文件一直都能放" };
  if (source.id === "qishui") return { tone: "none", text: "还接不上，它没有公开的登录方式" };
  if (!isLoggedIn) return { tone: "need", text: "要登录" };
  if (!source.enabled) return { tone: "none", text: "关着，搜歌时不去找" };
  if (isTesting) return { tone: "none", text: "正在试" };
  const { status, latencyMs, lastChecked, message = "" } = source.health;
  const when = testedWhen(lastChecked, now);
  if (status === "normal") return { tone: "ok", text: `能用，${latencyMs} 毫秒${when}` };
  if (status === "error") {
    const isTimeout = /超时|没有回应/.test(message);
    return { tone: "bad", text: `连不上，${isTimeout ? "4 秒没有回应" : "网络不通"}${when}` };
  }
  if (status === "degraded") {
    const code = /(\d{3})(?!\d)/.exec(message)?.[1];
    return /异常|返回错误/.test(message)
      ? { tone: "bad", text: `连不上，它返回错误${code ? ` ${code}` : ""}${when}` }
      : { tone: "ok", text: `能用，有点慢，${latencyMs} 毫秒${when}` };
  }
  return { tone: "none", text: "登录好了，还没试过连接" };
}

export function scriptStatus(
  isRunning: boolean,
  result: LxScriptCheck | null | undefined
): SourceStatus {
  if (isRunning) return { tone: "none", text: "正在试" };
  if (!result) return { tone: "none", text: "还没试过" };
  if (!result.success) return { tone: "bad", text: `连不上，${result.message}` };
  const working = result.platforms.filter((item) => item.ok).length;
  return {
    tone: "ok",
    text: working < result.platforms.length ? `能用，${working} 个平台连得上` : "能用",
  };
}
