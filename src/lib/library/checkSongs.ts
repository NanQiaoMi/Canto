import type { Playlist, Song } from "@/types/song";
import { songKey } from "./songSwaps";

export interface SongPlace {
  song: Song;
  /** 在哪几处用到，给人看的 */
  places: string[];
}

/** 曲库、歌单和喜欢的歌合在一起，同一首只试一遍 */
export function collectSongs(
  library: Song[],
  playlists: Playlist[],
  favorites: Song[]
): SongPlace[] {
  const found = new Map<string, SongPlace>();
  const add = (song: Song, place: string) => {
    const key = songKey(song);
    const known = found.get(key);
    if (!known) found.set(key, { song, places: [place] });
    else if (!known.places.includes(place)) known.places.push(place);
  };
  for (const song of library) add(song, "曲库");
  for (const { title, songs } of playlists) for (const song of songs) add(song, `歌单「${title}」`);
  for (const song of favorites) add(song, "喜欢的歌");
  return [...found.values()];
}

interface CheckOptions<T> {
  isOk: (item: T, signal: AbortSignal) => Promise<boolean>;
  /** 放不了的接着做什么（找别的来源） */
  onBad: (item: T) => Promise<void> | void;
  onDone: (done: number) => void;
  signal: AbortSignal;
  concurrency?: number;
}

/** 逐首试，同时最多试几首；中途停下的那几首不算放不了 */
export async function checkSongs<T>(
  items: readonly T[],
  { isOk, onBad, onDone, signal, concurrency = 3 }: CheckOptions<T>
): Promise<void> {
  let next = 0;
  let done = 0;
  const work = async () => {
    while (!signal.aborted && next < items.length) {
      const item = items[next++];
      const ok = await isOk(item, signal).catch(() => false);
      if (signal.aborted) return;
      done += 1;
      onDone(done);
      if (!ok) await onBad(item);
    }
  };
  await Promise.all(Array.from({ length: concurrency }, work));
}
