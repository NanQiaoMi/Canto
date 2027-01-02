import type { Song } from "@/types/song";

/** 不同平台的编号会撞上，要连平台一起认 */
export const songKey = ({ id, source }: Pick<Song, "id" | "source">): string =>
  `${source ?? ""}:${id}`;

/** 哪首换成哪首；null 是直接拿掉 */
export type SongSwaps = ReadonlyMap<string, Song | null>;

/** 按位置换掉或拿掉几首。换上的那首已经在里面，就不再放第二遍；没有要动的原样返回 */
export function swapSongs(songs: Song[], swaps: SongSwaps): Song[] {
  if (!songs.some((song) => swaps.has(songKey(song)))) return songs;
  const present = new Set(songs.map(songKey).filter((key) => !swaps.has(key)));
  const result: Song[] = [];
  for (const song of songs) {
    const next = swaps.get(songKey(song));
    if (next === undefined) result.push(song);
    else if (next && !present.has(songKey(next))) {
      present.add(songKey(next));
      result.push(next);
    }
  }
  return result;
}

/** 撤销一次改动：回到改之前的样子，但保留这几秒里别处新加和新删的 */
export function undoSongs(before: Song[], after: Song[], now: Song[]): Song[] {
  if (now === after) return before;
  const keys = (songs: Song[]) => new Set(songs.map(songKey));
  const [wasIn, leftIn, isIn] = [keys(before), keys(after), keys(now)];
  return [
    ...before.filter((song) => !leftIn.has(songKey(song)) || isIn.has(songKey(song))),
    ...now.filter((song) => !leftIn.has(songKey(song)) && !wasIn.has(songKey(song))),
  ];
}
