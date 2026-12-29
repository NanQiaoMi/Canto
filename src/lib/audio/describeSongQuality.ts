import type { Song } from "@/types/song";

/** 在线解析结果会在运行时附带的音质/来源字段。 */
export type SongWithSourceInfo = Song & { quality?: string; sourceLabel?: string };

const LOSSLESS_FORMATS = new Set(["flac", "wav", "alac", "ape", "aiff"]);
const QUALITY_LABELS: Record<string, string> = {
  hires: "Hi-Res",
  lossless: "无损",
  high: "高品质",
  standard: "标准",
};

const SOURCE_LABELS: Record<string, string> = {
  local: "本地文件",
  upload: "本地文件",
  offline: "离线缓存",
};

/** 文件里量到的格式，例如 FLAC 44.1kHz；一样都不知道就是空的 */
export function describeSongFormat(song: Song | null): string {
  if (!song) return "";
  return [
    song.format?.replace(/^\./, "").toUpperCase(),
    song.sampleRate ? `${song.sampleRate / 1000}kHz` : undefined,
    // 数据源里 kbps 与 bps 混用
    song.bitRate
      ? `${Math.round(song.bitRate >= 10000 ? song.bitRate / 1000 : song.bitRate)}kbps`
      : undefined,
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * 音质标签的各段文字。只使用歌曲自带的信息，未知的部分直接省略——
 * 不得用默认值填充，否则会把普通文件标成 Hi-Res。
 */
export function describeSongQuality(song: SongWithSourceInfo | null): string[] {
  if (!song) return [];

  const format = song.format?.replace(/^\./, "").toLowerCase();
  const quality = song.quality
    ? (QUALITY_LABELS[song.quality.toLowerCase()] ?? song.quality)
    : format && LOSSLESS_FORMATS.has(format)
      ? "无损"
      : undefined;
  const spec = describeSongFormat(song);
  const source = song.sourceLabel || (song.source && (SOURCE_LABELS[song.source] ?? song.source));

  return [quality, spec, source].filter((part): part is string => Boolean(part));
}
