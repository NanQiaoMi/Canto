import { isClip, isPlaceholderUrl, totalBytesOf } from "@/lib/audio/clipCheck";
import type { Song } from "@/types/song";
import type { LXCustomScript } from "@/types/sourceConfig";
import { buildLxMusicInfo, planLxQualities } from "./lx/musicInfo";
import {
  LX_PLATFORMS,
  LX_PLATFORM_LABELS,
  type LxPlatform,
  type LxSessionInfo,
} from "./lx/protocol";
import { closeLxScriptHost, getLxScriptHost, type LxScriptHost } from "./lx/scriptHost";
import { loadStoredScript } from "./lx/scriptStore";
import { makeLxSongId, parseLxSongRef } from "./lx/songId";

const SCRIPT_DOWNLOAD_TIMEOUT_MS = 15_000;
const ACTION_TIMEOUT_MS = 20_000;
const SEARCH_TIMEOUT_MS = 10_000;

export interface LxMusicUrl {
  url: string;
  quality?: string;
  format?: string;
}

export interface LxPlatformCheck {
  platform: LxPlatform;
  ok: boolean;
  latencyMs: number;
  message: string;
}

export interface LxScriptCheck {
  success: boolean;
  message: string;
  platforms: LxPlatformCheck[];
}

/** 试连接用的样例歌曲，用各平台自己的编号。网易云没有《晴天》的原版，换成《海阔天空》 */
const SAMPLE_SONG = {
  title: "晴天",
  artist: "周杰伦",
  album: "叶惠美",
  duration: 269,
  source: "lx_custom",
};
const SAMPLES: Record<LxPlatform, Song> = {
  wy: {
    id: makeLxSongId("wy", "347230"),
    title: "海阔天空",
    artist: "Beyond",
    album: "海阔天空",
    duration: 326,
    source: "lx_custom",
  },
  tx: { ...SAMPLE_SONG, id: makeLxSongId("tx", "0039MnYb0qxYhV") },
  kw: { ...SAMPLE_SONG, id: makeLxSongId("kw", "228908") },
  kg: { ...SAMPLE_SONG, id: makeLxSongId("kg", "B3A52A7A958BF0AED0EBFBA2E9A818B7", "966846") },
  mg: { ...SAMPLE_SONG, id: makeLxSongId("mg", "3790007", "60054701923") },
};

/** 用不了的时候，把作者的更新提醒一起说出来 */
const noticeOf = (host: LxScriptHost | undefined): string => {
  const text = host?.updateNotice.replace(/\s+/g, " ").trim();
  return text ? `。作者的提醒：${text.slice(0, 80)}` : "";
};

const errorText = (error: unknown): string =>
  error instanceof Error ? error.message || error.name : String(error);

function readUrl(result: unknown): string | null {
  const value =
    typeof result === "string" ? result : (result as { url?: unknown } | null | undefined)?.url;
  const url = typeof value === "string" ? value.trim() : "";
  return /^https?:\/\//i.test(url) && url.length <= 4096 ? url : null;
}

const ONLY_CLIP = "给的只是一小段提示音或试听，不是整首歌";

/** 链接能给出来不等于能听，读两个字节看看对方是不是真的在给音频 */
async function probeAudio(
  url: string,
  seconds: number,
  signal?: AbortSignal
): Promise<string | null> {
  if (isPlaceholderUrl(url)) return ONLY_CLIP;
  const timeout = AbortSignal.timeout(12_000);
  try {
    const response = await fetch(`/api/audio/proxy?url=${encodeURIComponent(url)}`, {
      headers: { Range: "bytes=1-2" },
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    const type = response.headers.get("content-type") ?? "";
    await response.body?.cancel().catch(() => {});
    if (!response.ok) return `给了链接，但打不开（${response.status}）`;
    if (/text\/|json|image\//i.test(type)) return "给了链接，但不是音频";
    if (isClip(totalBytesOf(response), seconds)) return ONLY_CLIP;
    return null;
  } catch {
    return "给了链接，但打不开";
  }
}

/**
 * 洛雪（LX Music）自定义源的入口：找到脚本内容，放进独立线程运行，再向它要播放链接。
 * 脚本运行环境见 lx/session.ts，联网中转见 lx/server/relay.ts。
 */
export class LXRunner {
  private static scriptCodeCache = new Map<string, string>();

  public static cacheScriptCode(scriptId: string, code: string) {
    if (scriptId && code) this.scriptCodeCache.set(scriptId, code);
  }

  /** 脚本被删掉或换了内容时，停下它的线程 */
  public static forgetScript(scriptId: string) {
    this.scriptCodeCache.delete(scriptId);
    closeLxScriptHost(scriptId);
  }

  private static async downloadScript(url: string): Promise<string> {
    const local = url.startsWith("/");
    const target = local ? url : `/api/sources/lx?url=${encodeURIComponent(url)}`;
    const response = await fetch(target, {
      signal: AbortSignal.timeout(SCRIPT_DOWNLOAD_TIMEOUT_MS),
    });
    const text = await response.text();
    let code = text;
    try {
      const data = JSON.parse(text) as { content?: string; message?: string };
      if (!response.ok) throw new Error(data.message || `HTTP ${response.status}`);
      code = data.content ?? "";
    } catch (error) {
      if (!response.ok) throw error;
    }
    return code;
  }

  public static async ensureScriptContent(script: LXCustomScript): Promise<string> {
    if (script.scriptContent?.trim()) {
      this.scriptCodeCache.set(script.id, script.scriptContent);
      return script.scriptContent;
    }
    const cached = this.scriptCodeCache.get(script.id);
    if (cached) return cached;

    let code = (await loadStoredScript(script.id)) ?? "";
    if (!code && script.scriptUrl) {
      try {
        code = await this.downloadScript(script.scriptUrl);
      } catch (error) {
        console.warn(`[LXRunner] 没能读到脚本 ${script.name}:`, errorText(error));
      }
    }
    if (code) this.scriptCodeCache.set(script.id, code);
    return code;
  }

  private static async requestUrl(
    host: LxScriptHost,
    info: LxSessionInfo,
    song: Song,
    quality: string,
    signal?: AbortSignal
  ): Promise<LxMusicUrl> {
    const exported = ["getMusicUrl", "url"].find((name) => info.exportNames.includes(name));
    if (!info.hasRequestHandler) {
      if (!exported) throw new Error("脚本没有取链接的方法");
      const result = await host.callExport(exported, [song, quality], ACTION_TIMEOUT_MS);
      const url = readUrl(result);
      if (!url) throw new Error("脚本没有给出链接");
      return { url, quality };
    }

    const ref = parseLxSongRef(song.id, song.source);
    if (!ref) throw new Error("认不出这首歌属于哪个平台");
    if (info.sources && !info.sources[ref.platform]) {
      throw new Error(`脚本不支持${LX_PLATFORM_LABELS[ref.platform]}`);
    }
    const musicInfo = buildLxMusicInfo(ref, song);
    let lastError: unknown = new Error("脚本没有给出链接");
    for (const type of planLxQualities(quality, ref.platform, info.sources)) {
      try {
        const result = await host.callAction(
          { source: ref.platform, action: "musicUrl", info: { type, musicInfo } },
          ACTION_TIMEOUT_MS,
          signal
        );
        const url = readUrl(result);
        if (!url) continue;
        const problem = await probeAudio(url, song.duration, signal);
        if (!problem) return { url, quality: type };
        lastError = new Error(problem);
      } catch (error) {
        lastError = error;
        if (signal?.aborted) break;
      }
    }
    throw lastError;
  }

  /** 解析指定歌曲的音频直链；拿不到时返回 null。 */
  public static async getMusicUrl(
    script: LXCustomScript,
    song: Song,
    quality: string = "320k",
    signal?: AbortSignal
  ): Promise<LxMusicUrl | null> {
    if (!script.enabled) return null;
    try {
      const code = await this.ensureScriptContent(script);
      if (!code || signal?.aborted) return null;
      const host = getLxScriptHost(script.id, code);
      return await this.requestUrl(host, await host.ready, song, quality, signal);
    } catch (error) {
      if (!signal?.aborted) {
        console.warn(`[LXRunner] ${script.name} 没拿到链接:`, errorText(error));
      }
      return null;
    }
  }

  /** 真的向脚本要一次链接，逐个平台报告能不能用。 */
  public static async checkScript(key: string, code: string): Promise<LxScriptCheck> {
    if (!code.trim()) return { success: false, message: "脚本内容是空的", platforms: [] };
    let host: LxScriptHost | undefined;
    let info: LxSessionInfo;
    try {
      host = getLxScriptHost(key, code);
      info = await host.ready;
    } catch (error) {
      const message = `脚本运行异常：${errorText(error)}${noticeOf(host)}`;
      return { success: false, message, platforms: [] };
    }
    if (!info.hasRequestHandler) {
      const usable = info.exportNames.length > 0;
      return {
        success: usable,
        message: usable ? "脚本能运行，但看不出支持哪些平台" : "这不是洛雪音源脚本",
        platforms: [],
      };
    }

    const wanted = LX_PLATFORMS.filter((platform) => !info.sources || info.sources[platform]);
    const platforms = await Promise.all(
      wanted.map(async (platform): Promise<LxPlatformCheck> => {
        const startedAt = Date.now();
        let message = "能用";
        let ok = false;
        try {
          await this.requestUrl(host, info, SAMPLES[platform], "128k");
          ok = true;
        } catch (error) {
          message = errorText(error);
        }
        return { platform, ok, message, latencyMs: Date.now() - startedAt };
      })
    );
    const working = platforms.filter((item) => item.ok);
    if (platforms.length === 0) {
      return { success: false, message: "脚本没有声明支持的平台", platforms };
    }
    return {
      success: working.length > 0,
      message:
        working.length > 0
          ? `连上了，${working.map((item) => LX_PLATFORM_LABELS[item.platform]).join("、")}能用`
          : `脚本能运行，但它的服务器现在给不出链接${noticeOf(host)}`,
      platforms,
    };
  }

  /** 搜歌。脚本自带搜索就用它的，否则用各平台的公开搜索。 */
  public static async search(
    script: LXCustomScript,
    keyword: string,
    page: number = 1,
    limit: number = 20,
    signal?: AbortSignal
  ): Promise<Song[]> {
    if (!script.enabled || !keyword.trim()) return [];
    let platforms: string[] = [];
    try {
      const code = await this.ensureScriptContent(script);
      if (code) {
        const host = getLxScriptHost(script.id, code);
        const info = await host.ready;
        if (info.exportNames.includes("search")) {
          const args = [keyword, page, limit];
          const found = await host.callExport("search", args, SEARCH_TIMEOUT_MS);
          if (Array.isArray(found)) return found.map((raw) => this.normalizeSong(raw));
        }
        platforms = LX_PLATFORMS.filter((platform) => info.sources?.[platform]);
      }
    } catch (error) {
      console.warn(`[LXRunner] ${script.name} 没准备好，先按全部平台搜:`, errorText(error));
    }
    return this.searchPublic(keyword, platforms, limit, signal);
  }

  private static async searchPublic(
    keyword: string,
    platforms: string[],
    limit: number,
    signal?: AbortSignal
  ): Promise<Song[]> {
    const params = new URLSearchParams({ keywords: keyword.trim(), limit: String(limit) });
    if (platforms.length > 0) params.set("platforms", platforms.join(","));
    const timeout = AbortSignal.timeout(SEARCH_TIMEOUT_MS);
    const response = await fetch(`/api/sources/lx/search?${params}`, {
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) throw new Error(`洛雪搜索没有回应（${response.status}）`);
    const data = (await response.json()) as { results?: Partial<Record<LxPlatform, Song[]>> };

    // 各平台轮流取，同名同歌手的只留一首
    const lists = LX_PLATFORMS.map((platform) => data.results?.[platform] ?? []);
    const seen = new Set<string>();
    const songs: Song[] = [];
    const longest = Math.max(0, ...lists.map((list) => list.length));
    for (let index = 0; index < longest; index += 1) {
      for (const list of lists) {
        const song = list[index];
        if (!song) continue;
        const key = `${song.title}-${song.artist}`.toLowerCase().replace(/\s+/g, "");
        if (seen.has(key)) continue;
        seen.add(key);
        songs.push(song);
      }
    }
    return songs.slice(0, limit);
  }

  /** 将脚本自带搜索返回的数据整理成 Song */
  private static normalizeSong(input: unknown): Song {
    const raw = (input ?? {}) as Record<string, string | number | undefined>;
    return {
      id: String(raw.id || raw.songmid || raw.hash || `lx-${Date.now()}`),
      title: String(raw.title || raw.name || "未知曲目"),
      artist: String(raw.artist || raw.singer || "未知歌手"),
      album: String(raw.album || ""),
      duration: Number(raw.duration) || Math.round(Number(raw.interval)) || 0,
      cover: String(raw.cover || raw.pic || raw.img || "/default-cover.svg"),
      source: "lx_custom",
      audioUrl: String(raw.audioUrl || raw.url || ""),
      format: String(raw.format || "mp3"),
    };
  }
}
