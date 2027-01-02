import type { Playlist, Song } from "@/types/song";
import { PLAYLISTS_KEY as STORAGE_KEY, PLAYLISTS_RESTORED } from "./savedPlaylists";

// 撤销时歌单页可能已经关掉又打开过，所以只改存着的那份，再告诉页面重读
export { PLAYLISTS_RESTORED };

export interface RemovedSong {
  song: Song;
  index: number;
}

function insertAt<T>(list: T[], item: T, index: number): T[] {
  const next = [...list];
  next.splice(Math.min(index, next.length), 0, item);
  return next;
}

export function putPlaylistBack(lists: Playlist[], playlist: Playlist, index: number): Playlist[] {
  return lists.some((item) => item.id === playlist.id) ? lists : insertAt(lists, playlist, index);
}

export function putSongsBack(
  lists: Playlist[],
  playlistId: string,
  removed: RemovedSong[]
): Playlist[] {
  return lists.map((playlist) => {
    const has = new Set(playlist.songs.map((song) => song.id));
    if (playlist.id !== playlistId || removed.some(({ song }) => has.has(song.id))) return playlist;
    return {
      ...playlist,
      songs: removed.reduce(
        (songs, { song, index }) => insertAt(songs, song, index),
        playlist.songs
      ),
    };
  });
}

/** 改存着的歌单，数据格式不变 */
export function restorePlaylists(change: (lists: Playlist[]) => Playlist[]): void {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(saved)) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(change(saved as Playlist[])));
  } catch {
    return;
  }
  window.dispatchEvent(new Event(PLAYLISTS_RESTORED));
}
