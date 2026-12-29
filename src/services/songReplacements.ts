import { songKey } from "@/lib/library/songSwaps";
import { isLocalSong, normalizeTrackKey } from "@/lib/search/onlineSearch";
import type { Song } from "@/types/song";
import { multiSourceResolver } from "./MultiSourceResolver";
import { canPlay, isSameLength } from "./playability";

/** 一首歌最多试这么多个别的来源 */
const MOST_TRIES = 4;

const artistsOf = (artist: string) =>
  artist
    .split(/[;、,，/&]/)
    .map((name) => normalizeTrackKey(name, ""))
    .filter((name) => name !== "::");

/** 歌名一样、歌手对得上、长度也差不多，才算同一首 */
export function isSameSong(a: Song, b: Song): boolean {
  if (normalizeTrackKey(a.title, "") !== normalizeTrackKey(b.title, "")) return false;
  const artists = new Set(artistsOf(a.artist));
  if (!artistsOf(b.artist).some((name) => artists.has(name))) return false;
  return !b.duration || isSameLength(b.duration, a.duration);
}

/** 先看曲库里有没有同一首的文件，再去各平台找；找到的都真的试过能放 */
export async function findReplacement(
  song: Song,
  localSongs: Song[],
  signal: AbortSignal
): Promise<Song | null> {
  const isOther = (other: Song) => songKey(other) !== songKey(song) && isSameSong(song, other);
  const local = localSongs.find((other) => isLocalSong(other) && isOther(other));
  if (local) return local;

  const query = `${song.title} ${song.artist}`.trim();
  const { all } = await multiSourceResolver.searchOnlineMusicSegmented(query, { signal });
  for (const other of all.filter(isOther).slice(0, MOST_TRIES)) {
    if (signal.aborted) return null;
    // 有的来源不写时长：拿原来那首的去对，免得换成一小段试听
    const candidate = { ...other, duration: other.duration || song.duration };
    if (await canPlay(candidate, signal).catch(() => false)) return candidate;
  }
  return null;
}
