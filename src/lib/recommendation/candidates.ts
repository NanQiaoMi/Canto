/** 每日推荐和智能混音共用的候选歌：从哪里来、为什么推，合并去重后再排先后。 */
import { normalizeTrackKey } from "@/lib/search/onlineSearch";
import { songsData } from "@/data/songsData";
import type { Song } from "@/types/song";
import { isLowQualityOrNoiseTrack } from "@/utils/recommendationLogic";

export type CandidateKind = "library" | "account" | "favorite" | "history" | "playlist" | "chart";

export interface Candidate {
  song: Song;
  kind: CandidateKind;
  /** 直接给人看的一句理由；曲库里的歌留空，由听歌记录去解释 */
  reason: string;
}

const DEMO_IDS = new Set(songsData.map((song) => String(song.id)));

/** 自带的示例歌只用来试播放，不参加推荐 */
export const isDemoSong = (song: Pick<Song, "id" | "source">): boolean =>
  song.source === "demo" || DEMO_IDS.has(String(song.id));

export interface Blocked {
  songIds?: ReadonlySet<string>;
  artists?: ReadonlySet<string>;
}

/** 同一首歌在好几处出现时，留排在前面的那处 */
export function mergeCandidates(groups: Candidate[][], blocked: Blocked = {}): Candidate[] {
  const seen = new Set<string>();
  return groups.flat().filter(({ song }) => {
    if (!song?.id || !song.title || isDemoSong(song)) return false;
    if (blocked.songIds?.has(song.id)) return false;
    if (blocked.artists?.has((song.artist || "").toLowerCase().trim())) return false;
    if (isLowQualityOrNoiseTrack(song).isLowQuality) return false;
    const track = normalizeTrackKey(song.title, song.artist);
    if (seen.has(song.id) || seen.has(track)) return false;
    seen.add(song.id);
    seen.add(track);
    return true;
  });
}

/** 从很长的歌单里均匀取一些，不总是开头那几首 */
export function sampleEvenly<T>(items: readonly T[], limit: number): T[] {
  if (items.length <= limit) return [...items];
  return Array.from({ length: limit }, (_, i) => items[Math.floor((i * items.length) / limit)]);
}

/** 同样的文字永远得到同样的 0 到 1 之间的数：一天里重开页面，顺序不变 */
export function steadyRandom(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  }
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  return ((hash ^ (hash >>> 13)) >>> 0) / 4294967296;
}

const KIND_BONUS: Record<CandidateKind, number> = {
  account: 30,
  playlist: 10,
  favorite: 0,
  history: 0,
  library: 0,
  chart: 0,
};
const isFamiliar = ({ kind }: Candidate) =>
  kind === "library" || kind === "favorite" || kind === "history";

/**
 * 熟悉的和新鲜的交替着来；同一位歌手先只出一首，其余排到后面备用。
 * seed 决定同分的歌谁先谁后，换一批就是换一个 seed。
 */
export function arrangeDaily(
  candidates: readonly Candidate[],
  scoreOf: (song: Song) => number,
  seed: string
): Candidate[] {
  const ranked = candidates
    .map((item) => ({
      item,
      score:
        scoreOf(item.song) + KIND_BONUS[item.kind] + steadyRandom(`${seed}:${item.song.id}`) * 30,
    }))
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item);

  const lanes = [ranked.filter(isFamiliar), ranked.filter((item) => !isFamiliar(item))];
  const mixed: Candidate[] = [];
  for (let i = 0; i < Math.max(lanes[0].length, lanes[1].length); i++) {
    for (const lane of lanes) if (lane[i]) mixed.push(lane[i]);
  }
  const artists = new Set<string>();
  const first: Candidate[] = [];
  const later: Candidate[] = [];
  for (const item of mixed) {
    const artist = (item.song.artist || "").toLowerCase().trim();
    (artist && artists.has(artist) ? later : first).push(item);
    artists.add(artist);
  }
  return [...first, ...later];
}
