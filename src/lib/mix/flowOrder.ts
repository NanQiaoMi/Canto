import type { Song } from "@/types/song";

/** 一首歌量出来的速度和情绪；没有量过就空着 */
export interface SongFeel {
  bpm?: number;
  /** x 是阴郁到明亮，y 是安静到有劲，都在 -1 到 1 之间 */
  mood?: { x: number; y: number };
}

/** 半速、倍速听起来是合拍的，取最近的那种 */
function tempoGap(a: number, b: number): number {
  return Math.min(Math.abs(a - b), Math.abs(a - b * 2), Math.abs(a * 2 - b)) / 40;
}

const UNKNOWN_GAP = 0.5;

export function feelGap(a: SongFeel, b: SongFeel): number {
  const tempo = a.bpm && b.bpm ? Math.min(1, tempoGap(a.bpm, b.bpm)) : UNKNOWN_GAP;
  const mood =
    a.mood && b.mood
      ? Math.min(1, Math.hypot(a.mood.x - b.mood.x, a.mood.y - b.mood.y) / 1.5)
      : UNKNOWN_GAP;
  return tempo + mood;
}

/** 从第一首开始，每次接速度和情绪最近的一首；同一位歌手不连着放。 */
export function orderByFlow(songs: readonly Song[], feelOf: (song: Song) => SongFeel): Song[] {
  if (songs.length < 3) return [...songs];
  const feels = new Map(songs.map((song) => [song.id, feelOf(song)]));
  const [first, ...rest] = songs;
  const ordered = [first];
  while (rest.length > 0) {
    const last = ordered[ordered.length - 1];
    let best = 0;
    let bestGap = Infinity;
    rest.forEach((song, index) => {
      const gap =
        feelGap(feels.get(last.id) ?? {}, feels.get(song.id) ?? {}) +
        (song.artist === last.artist ? 0.8 : 0) +
        index * 0.02; // 差不多时按原来的先后
      if (gap < bestGap) [best, bestGap] = [index, gap];
    });
    ordered.push(...rest.splice(best, 1));
  }
  return ordered;
}
