import type { Song } from "@/types/song";

/**
 * 「快速来一组」：不需要种子曲，按新鲜度 / 播放次数 / 歌手多样性加权随机抽 N 首。
 * PR-4 从已下线的 InstantMix（灵感瞬间）面板原样抽出，权重与抽样规则不变。
 */

export interface WeightedSong {
  song: Song;
  weight: number;
}

export interface PlayHistoryLookup {
  getPlayCount: (songId: string) => number;
  getLastPlayedAt: (songId: string) => number | null | undefined;
}

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export function weightSongsForInstantMix(
  songs: readonly Song[],
  history: PlayHistoryLookup,
  now: number = Date.now()
): WeightedSong[] {
  const artistCount = new Map<string, number>();

  const weighted = songs.map((song) => {
    let weight = 1;
    const playCount = history.getPlayCount(song.id);
    const lastPlayedAt = history.getLastPlayedAt(song.id);

    if (playCount === 0) {
      weight *= 3;
    } else if (lastPlayedAt) {
      const daysSincePlayed = (now - lastPlayedAt) / ONE_DAY_MS;
      if (daysSincePlayed > 30) {
        weight *= 2.5;
      } else if (daysSincePlayed > 7) {
        weight *= 1.5;
      } else if (daysSincePlayed < 1) {
        weight *= 0.3;
      }
    }

    if (playCount > 0 && playCount <= 5) {
      weight *= 1.5;
    } else if (playCount > 10) {
      weight *= 1.2;
    }

    const currentArtistCount = artistCount.get(song.artist) || 0;
    artistCount.set(song.artist, currentArtistCount + 1);
    if (currentArtistCount > 0) {
      weight *= Math.pow(0.7, currentArtistCount);
    }

    return { song, weight };
  });

  return weighted.sort((a, b) => b.weight - a.weight);
}

/** 按权重不放回抽样；抽中某歌手后，同歌手剩余曲目权重 ×0.3，避免连着出现。 */
export function pickWeightedSongs(
  weightedSongs: readonly WeightedSong[],
  count: number,
  random: () => number = Math.random
): Song[] {
  const selected: Song[] = [];
  const usedArtists = new Set<string>();
  const available = weightedSongs.map((item) => ({ ...item }));

  for (let i = 0; i < count && available.length > 0; i++) {
    const totalWeight = available.reduce((sum, item) => sum + item.weight, 0);
    let remaining = random() * totalWeight;
    let pickedIndex = available.length - 1;

    for (let j = 0; j < available.length; j++) {
      remaining -= available[j].weight;
      if (remaining <= 0) {
        pickedIndex = j;
        break;
      }
    }

    const [picked] = available.splice(pickedIndex, 1);
    usedArtists.add(picked.song.artist);
    selected.push(picked.song);

    for (const item of available) {
      if (usedArtists.has(item.song.artist)) item.weight *= 0.3;
    }
  }

  return selected;
}

export function buildInstantMix(
  songs: readonly Song[],
  count: number,
  history: PlayHistoryLookup,
  options: { now?: number; random?: () => number } = {}
): Song[] {
  const actualCount = Math.min(Math.max(0, Math.floor(count)), songs.length);
  if (actualCount === 0) return [];
  return pickWeightedSongs(
    weightSongsForInstantMix(songs, history, options.now),
    actualCount,
    options.random
  );
}
