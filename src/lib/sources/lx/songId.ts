import type { LxPlatform } from "./protocol";
import { LX_PLATFORMS } from "./protocol";

/**
 * 洛雪搜到的歌，编号写成「lx:平台:编号:附加编号」。
 * 取链接时必须知道编号属于哪个平台，而歌曲存盘时只保留 id，所以把平台写进 id 里。
 */
export function makeLxSongId(platform: LxPlatform, id: string, extra = ""): string {
  return ["lx", platform, id, ...(extra ? [extra] : [])].join(":");
}

export interface LxSongRef {
  platform: LxPlatform;
  id: string;
  extra: string;
}

const PLATFORM_ALIASES: Record<string, LxPlatform> = {
  netease: "wy",
  qq: "tx",
  kugou: "kg",
  kuwo: "kw",
  migu: "mg",
};

export function toLxPlatform(source: string | undefined): LxPlatform | null {
  const key = (source ?? "").toLowerCase();
  if ((LX_PLATFORMS as readonly string[]).includes(key)) return key as LxPlatform;
  return PLATFORM_ALIASES[key] ?? null;
}

/**
 * 用洛雪解析出链接后，歌的来源要不要跟着改。
 * 原来就知道平台的（例如网易云的歌）保持不变，改成 lx_custom 就分不清编号属于谁了。
 */
export function keepSongSource(current: string | undefined, resolved: string): string {
  return resolved === "lx_custom" && current && toLxPlatform(current) ? current : resolved;
}

/** 认不出平台时返回 null：宁可说没有，也不拿错平台的编号去换来另一首歌。 */
export function parseLxSongRef(
  id: string | undefined,
  source: string | undefined
): LxSongRef | null {
  const value = (id ?? "").trim();
  if (!value) return null;
  const [mark, platform, songId, extra = ""] = value.split(":");
  if (mark === "lx" && songId) {
    const known = toLxPlatform(platform);
    return known ? { platform: known, id: songId, extra } : null;
  }
  const known = toLxPlatform(source);
  if (known) return { platform: known, id: value, extra: "" };
  if (source !== "lx_custom" && source !== "lx") return null;
  // 旧版本存下的洛雪歌曲没有平台，只能按编号的样子判断
  if (/^[0-9a-f]{32}$/i.test(value)) return { platform: "kg", id: value, extra: "" };
  if (/^\d+$/.test(value)) return { platform: "wy", id: value, extra: "" };
  if (/^[0-9A-Za-z]{14}$/.test(value)) return { platform: "tx", id: value, extra: "" };
  return null;
}
