import { isLocalSong, SEARCH_PROVIDER_LABELS } from "@/lib/search/onlineSearch";
import type { Song } from "@/types/song";
import { findDuplicates, qualityOf } from "./duplicates";

export interface LibraryFacts {
  total: number;
  /** 来自哪里，多的在前 */
  sources: [name: string, count: number][];
  lossless: number;
  lossy: number;
  /** 网上的歌要放的时候才知道，本地的没写格式 */
  unknownQuality: number;
  /** 有损那些的平均码率 */
  lossyKbps: number | null;
  noCover: number;
  /** 只数本地文件：网上的歌词是放的时候现取的 */
  noLyrics: number;
  /** 多出来的几份 */
  extraCopies: number;
}

export function libraryFacts(
  songs: Song[],
  bytesOf: (id: string) => number | undefined,
  hasCover: (cover: string | undefined) => boolean
): LibraryFacts {
  const sources = new Map<string, number>();
  const facts = { lossless: 0, lossy: 0, unknownQuality: 0, noCover: 0, noLyrics: 0 };
  let lossySum = 0;
  let lossyKnown = 0;
  for (const song of songs) {
    const isLocal = isLocalSong(song);
    const name = isLocal ? "导入的文件" : (SEARCH_PROVIDER_LABELS[song.source] ?? "别的来源");
    sources.set(name, (sources.get(name) ?? 0) + 1);
    const { isLossless, kbps } = qualityOf(song, bytesOf(song.id));
    if (isLossless === null) facts.unknownQuality += 1;
    else if (isLossless) facts.lossless += 1;
    else {
      facts.lossy += 1;
      if (kbps) {
        lossySum += kbps;
        lossyKnown += 1;
      }
    }
    if (!hasCover(song.cover)) facts.noCover += 1;
    if (isLocal && !song.lyrics?.trim()) facts.noLyrics += 1;
  }
  return {
    ...facts,
    total: songs.length,
    sources: [...sources].sort(([, a], [, b]) => b - a),
    lossyKbps: lossyKnown > 0 ? Math.round(lossySum / lossyKnown) : null,
    extraCopies: findDuplicates(songs, bytesOf).reduce((sum, group) => sum + group.length - 1, 0),
  };
}
