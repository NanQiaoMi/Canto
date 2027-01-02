import type { Playlist, Song } from "@/types/song";
import { artKindOf } from "./playlistArt";

export const PLAYLISTS_KEY = "vibe_custom_playlists_v1";
/** 存着的歌单被别处改过，歌单页听到后重读 */
export const PLAYLISTS_RESTORED = "canto:playlists-restored";
/** 「全部曲库」只是个入口，歌曲永远现取，不存副本 */
export const LIBRARY_PLAYLIST_ID = "default-favorites";

export function readSavedPlaylists(): Playlist[] {
  if (typeof window === "undefined") return [];
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(PLAYLISTS_KEY) ?? "[]");
    return Array.isArray(saved) ? (saved as Playlist[]) : [];
  } catch {
    return [];
  }
}

/** 「全部曲库」永远排在最前面，存档里没有也补上 */
export function withLibraryPlaylist(lists: Playlist[]): Playlist[] {
  if (lists.some((item) => item.id === LIBRARY_PLAYLIST_ID)) return lists;
  const library = {
    id: LIBRARY_PLAYLIST_ID,
    title: "全部曲库 (默认)",
    cover: "/default-cover.svg",
    songs: [],
    createdAt: Date.now(),
  };
  return [library, ...lists];
}

/** 存不下时返回 false，由调用方告诉用户 */
export function writeSavedPlaylists(playlists: Playlist[]): boolean {
  try {
    localStorage.setItem(PLAYLISTS_KEY, JSON.stringify(playlists));
    return true;
  } catch {
    return false;
  }
}

/** 只留放歌和显示要用的字段；几百首一张的歌单，少存一点能多放几张 */
export function toSavedSong(song: Song): Song {
  const { id, title, artist, album, duration, cover, source, audioUrl } = song;
  return { id, title, artist, album, duration, cover, source, audioUrl };
}

export type PlaylistOrigin = NonNullable<Playlist["origin"]>;

export const sameOrigin = (a: PlaylistOrigin | undefined, b: PlaylistOrigin): boolean =>
  a?.platform === b.platform && a.id === b.id;

/** 自己做的封面，更新歌单时不能被平台的换掉 */
const keptCover = (item: Playlist, incoming: string) =>
  artKindOf(item.cover) ? item.cover : incoming;

/** 同一个平台歌单再导入一次就是更新：换掉歌曲，保留用户改过的名字和位置 */
export function putImportedPlaylist(
  lists: Playlist[],
  incoming: { title: string; cover: string; songs: Song[]; origin: PlaylistOrigin },
  now: number
): Playlist[] {
  const songs = incoming.songs.map(toSavedSong);
  if (lists.some((item) => sameOrigin(item.origin, incoming.origin))) {
    return lists.map((item) =>
      sameOrigin(item.origin, incoming.origin)
        ? {
            ...item,
            songs,
            cover: keptCover(item, incoming.cover),
            origin: incoming.origin,
            updatedAt: now,
          }
        : item
    );
  }
  return [
    ...lists,
    {
      id: `import-${incoming.origin.platform}-${incoming.origin.id}`,
      title: incoming.title,
      cover: incoming.cover || "/default-cover.svg",
      songs,
      createdAt: now,
      origin: incoming.origin,
    },
  ];
}
