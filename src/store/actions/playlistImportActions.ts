import {
  PLAYLISTS_RESTORED,
  putImportedPlaylist,
  readSavedPlaylists,
  sameOrigin,
  writeSavedPlaylists,
  type PlaylistOrigin,
} from "@/lib/library/savedPlaylists";
import type { FetchedPlaylist } from "@/lib/playlists/platforms";
import type { Song } from "@/types/song";
import {
  getCookieForPlatform,
  mapPlaylistSongs,
  resolvePlaylistTracksUrl,
} from "../userAccount/helpers";
import type { CloudPlaylist } from "../userAccount/types";
import { useUserAccountStore } from "../userAccountStore";

const PAGE = 1000;

type AccountPlaylistRef = Pick<CloudPlaylist, "id" | "source">;

/** 取账号歌单的全部歌曲；不动界面上正在看的那张 */
export async function loadAccountTracks(
  { id, source }: AccountPlaylistRef,
  signal?: AbortSignal
): Promise<Song[]> {
  const cookie = getCookieForPlatform(useUserAccountStore.getState(), source);
  const headers = { [source === "qq" ? "x-qq-cookie" : "x-netease-cookie"]: cookie };
  const songs: Song[] = [];
  for (;;) {
    const url = resolvePlaylistTracksUrl(id, source, songs.length, PAGE);
    const response = await fetch(url, { headers, signal });
    const data = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(data?.songs)) {
      throw new Error(data?.message || "平台没有回应");
    }
    const page = mapPlaylistSongs(data.songs, source);
    songs.push(...page);
    if (!data.hasMore || page.length === 0) return songs;
  }
}

export async function loadSharedPlaylist(link: string): Promise<FetchedPlaylist> {
  const response = await fetch("/api/playlist/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ link }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.message || "网络不通，过一会儿再试");
  return data as FetchedPlaylist;
}

export interface ImportResult {
  playlistId: string;
  title: string;
  saved: number;
  /** 平台上写的数量 */
  total: number;
}

function save(
  title: string,
  cover: string,
  total: number,
  songs: Song[],
  origin: PlaylistOrigin
): ImportResult {
  if (songs.length === 0) throw new Error("里面没有能读到的歌");
  const next = putImportedPlaylist(
    readSavedPlaylists(),
    { title, cover, songs, origin },
    Date.now()
  );
  if (!writeSavedPlaylists(next)) {
    throw new Error("浏览器里存不下了，先删掉几张不用的歌单");
  }
  window.dispatchEvent(new Event(PLAYLISTS_RESTORED));
  const playlistId = next.find((item) => sameOrigin(item.origin, origin))?.id ?? "";
  return { playlistId, title, saved: songs.length, total: Math.max(total, songs.length) };
}

export async function importAccountPlaylist(playlist: CloudPlaylist): Promise<ImportResult> {
  const songs = await loadAccountTracks(playlist);
  const origin = { platform: playlist.source, id: playlist.id, via: "account" as const };
  return save(playlist.name, playlist.coverImgUrl, playlist.trackCount, songs, origin);
}

export async function importSharedPlaylist(link: string): Promise<ImportResult> {
  const { platform, id, name, cover, total, songs } = await loadSharedPlaylist(link);
  return save(name, cover, total, songs, { platform, id, via: "link" });
}

const LINKS: Record<string, (id: string) => string> = {
  netease: (id) => `https://music.163.com/playlist?id=${id}`,
  qq: (id) => `https://y.qq.com/n/ryqq/playlist/${id}`,
  kugou: (id) => `https://www.kugou.com/yy/special/single/${id}.html`,
  kuwo: (id) => `https://www.kuwo.cn/playlist_detail/${id}`,
};

/** 再取一遍，换成平台上现在的歌 */
export async function resyncPlaylist(origin: PlaylistOrigin): Promise<ImportResult> {
  if (origin.via === "link") return importSharedPlaylist(LINKS[origin.platform]?.(origin.id) ?? "");
  const known = useUserAccountStore
    .getState()
    .userPlaylists.find((item) => item.id === origin.id && item.source === origin.platform);
  if (!known) throw new Error("账号里找不到这张歌单了，先看看是不是还登录着");
  return importAccountPlaylist(known);
}
