import { isLocalSong, normalizeTrackKey } from "@/lib/search/onlineSearch";
import type { Song } from "@/types/song";

/** 同名同歌手、长度也差不多才算同一首；差得多的多半是现场版或混音版 */
const SAME_SECONDS = 3;
const LOSSLESS = new Set(["flac", "wav", "aiff", "aif", "ape", "alac", "dsf", "dff", "wv", "tta"]);
/** m4a 里两种都有，按码率分 */
const M4A_LOSSLESS_KBPS = 400;

export interface SongQuality {
  /** 网上的歌要放的时候才知道 */
  isLossless: boolean | null;
  kbps: number | null;
}

/** 码率用文件大小除以时长算，不靠歌名猜 */
export function qualityOf(song: Song, bytes: number | undefined): SongQuality {
  if (!isLocalSong(song)) return { isLossless: null, kbps: null };
  const kbps = bytes && song.duration > 0 ? Math.round((bytes * 8) / song.duration / 1000) : null;
  const format = song.format?.toLowerCase();
  if (!format) return { isLossless: null, kbps };
  if (format === "m4a")
    return { isLossless: kbps === null ? null : kbps > M4A_LOSSLESS_KBPS, kbps };
  return { isLossless: LOSSLESS.has(format), kbps };
}

/** 一组就是同一首歌的几份，留下来建议的那份排在最前 */
export function findDuplicates(
  songs: Song[],
  bytesOf: (id: string) => number | undefined
): Song[][] {
  const byName = new Map<string, Song[]>();
  for (const song of songs) {
    // 没有歌名的认不出是不是同一首
    if (!song.title?.trim() || !song.artist?.trim()) continue;
    const key = normalizeTrackKey(song.title, song.artist);
    byName.set(key, [...(byName.get(key) ?? []), song]);
  }
  const scoreOf = (song: Song) => {
    const { isLossless, kbps } = qualityOf(song, bytesOf(song.id));
    return (isLocalSong(song) ? 1e6 : 0) + (isLossless ? 1e5 : 0) + (kbps ?? 0);
  };
  const groups: Song[][] = [];
  for (const same of byName.values()) {
    if (same.length < 2) continue;
    let rest = [...same].sort((a, b) => scoreOf(b) - scoreOf(a));
    while (rest.length > 1) {
      const [best] = rest;
      const isSame = (song: Song) => Math.abs(song.duration - best.duration) <= SAME_SECONDS;
      const group = rest.filter(isSame);
      if (group.length > 1) groups.push(group);
      rest = rest.filter((song) => song !== best && !isSame(song));
    }
  }
  return groups;
}
