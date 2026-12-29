import type { Song } from "@/types/song";
import type { LxPlatform, LxQuality, LxSources } from "./protocol";
import { LX_QUALITIES } from "./protocol";
import type { LxSongRef } from "./songId";

/** 按洛雪给脚本的格式描述一首歌，各平台多带的编号也放进去 */
export function buildLxMusicInfo(ref: LxSongRef, song: Song): Record<string, unknown> {
  const minutes = Math.floor((song.duration || 0) / 60);
  const seconds = Math.floor((song.duration || 0) % 60);
  const types = LX_QUALITIES.map((type) => ({ type, size: null }));
  const info: Record<string, unknown> = {
    name: song.title,
    singer: (song.artist || "").replace(/\//g, "、"),
    source: ref.platform,
    songmid: ref.id,
    interval: `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`,
    albumName: song.album || "",
    img: song.cover || null,
    typeUrl: {},
    types,
    _types: Object.fromEntries(types.map(({ type }) => [type, { size: null }])),
    // 本应用早期的脚本读的是这几个名字
    id: ref.id,
    title: song.title,
    artist: song.artist,
    album: song.album,
  };
  if (ref.platform === "kg") {
    info.hash = ref.id;
    info.albumId = ref.extra;
  } else if (ref.platform === "tx") {
    info.strMediaMid = ref.extra || ref.id;
  } else if (ref.platform === "mg") {
    info.copyrightId = ref.extra || ref.id;
  }
  return info;
}

const QUALITY_ALIASES: Record<string, LxQuality> = {
  "128k": "128k",
  standard: "128k",
  "320k": "320k",
  auto: "320k",
  flac: "flac",
  lossless: "flac",
  hires: "flac24bit",
  "24bit": "flac24bit",
  flac24bit: "flac24bit",
};

/**
 * 从想要的音质开始往下排；脚本声明过支持范围的，只留它支持的。
 * 想要的比它最低的还低时，用它最低的那档。
 */
export function planLxQualities(
  wanted: string,
  platform: LxPlatform,
  sources: LxSources | null
): string[] {
  const start = LX_QUALITIES.indexOf(QUALITY_ALIASES[wanted] ?? "320k");
  const ladder = LX_QUALITIES.slice(0, start + 1).reverse();
  const declared = sources?.[platform]?.qualitys ?? [];
  if (declared.length === 0) return ladder;
  const usable = ladder.filter((quality) => declared.includes(quality));
  if (usable.length > 0) return usable;
  return [LX_QUALITIES.find((quality) => declared.includes(quality)) ?? declared[0]];
}
