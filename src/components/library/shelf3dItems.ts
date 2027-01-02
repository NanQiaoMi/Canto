import { isPlaceholderCover } from "@/utils/placeholderCover";
import type { PlaylistGroup } from "@/store/playlistGroupStore";
import type { Song } from "@/types/song";

export type ShelfBrowseType = "playlists" | "tracks" | "favorites" | "recent" | "daily" | "offline";

/** 唱片架上的一张：歌单或单曲 */
export interface ShelfItem {
  id: string;
  type: "playlist" | "song";
  title: string;
  subtitle: string;
  /** 真实封面：1 张整面铺满，4 张拼四宫格，空数组画默认封套 */
  covers: string[];
  songs: Song[];
  song?: Song;
  /** 云端歌单的平台 id，曲目要打开时再取 */
  cloudId?: string;
  cloudSource?: string;
}

export interface CloudPlaylist {
  id: string | number;
  name: string;
  source: string;
  trackCount?: number;
  coverImgUrl?: string;
}

export interface CustomPlaylist {
  id: string;
  title: string;
  cover?: string;
  songs: Song[];
}

export interface ShelfSources {
  songs: Song[];
  offlineSongs: Song[];
  favorites: Song[];
  recent: Song[];
  groups: PlaylistGroup[];
  cloudPlaylists: CloudPlaylist[];
  customPlaylists: CustomPlaylist[];
}

const PLATFORM_NAMES: Record<string, string> = {
  netease: "网易云",
  qq: "QQ 音乐",
  kugou: "酷狗",
  qishui: "汽水音乐",
};

export const BROWSE_OPTIONS: { type: ShelfBrowseType; label: string; name: string }[] = [
  { type: "playlists", label: "歌单", name: "全部歌单" },
  { type: "tracks", label: "单曲", name: "全部单曲" },
  { type: "favorites", label: "收藏", name: "我的收藏" },
  { type: "recent", label: "最近", name: "最近播放" },
  { type: "offline", label: "离线", name: "离线歌曲" },
  { type: "daily", label: "每日", name: "每日推荐" },
];

const EMPTY_TEXT: Record<ShelfBrowseType, string> = {
  playlists: "还没有歌单",
  tracks: "曲库里还没有歌曲",
  favorites: "还没有收藏的歌曲",
  recent: "还没有播放记录",
  offline: "还没有离线歌曲",
  daily: "还没有每日推荐",
};

export function getShelfEmptyText(browseType: ShelfBrowseType, query: string): string {
  const q = query.trim();
  return q ? `没有找到“${q}”` : EMPTY_TEXT[browseType];
}

/** 默认封面和歌单初始化时塞的图库占位图都不算封面 */
function isRealCover(cover: string | undefined): cover is string {
  return Boolean(cover) && !cover!.includes("default-cover") && !isPlaceholderCover(cover!);
}

export function pickShelfCovers(songs: Song[], ownCover?: string): string[] {
  if (isRealCover(ownCover) && !ownCover.includes("images.unsplash.com")) return [ownCover];
  const covers: string[] = [];
  for (const song of songs) {
    if (isRealCover(song.cover) && !covers.includes(song.cover)) covers.push(song.cover);
    if (covers.length === 4) return covers;
  }
  return covers.slice(0, 1);
}

function mergeSongs(...lists: Song[][]): Song[] {
  const seen = new Set<string>();
  return lists.flat().filter((song) => {
    const id = String(song.id);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

const groupSongs = (groups: PlaylistGroup[], id: string) =>
  groups.find((group) => group.id === id)?.songs ?? [];

/** 各分类的真实歌曲；没有就是空，不拿曲库充数 */
export function getBrowseSongs(
  browseType: ShelfBrowseType,
  { songs, offlineSongs, favorites, recent, groups }: ShelfSources
): Song[] {
  switch (browseType) {
    case "favorites":
      return mergeSongs(favorites, groupSongs(groups, "favorites"));
    case "recent":
      return mergeSongs(recent, groupSongs(groups, "recent"));
    case "offline":
      return offlineSongs;
    case "daily":
      return groups.find((group) => group.type === "daily")?.songs ?? [];
    default:
      return songs;
  }
}

/** 歌单分类：只列有内容的歌单，系统自带的收藏 / 最近分组并入同名歌单 */
export function buildPlaylistItems(sources: ShelfSources): ShelfItem[] {
  const items: ShelfItem[] = [];
  const add = (id: string, title: string, songs: Song[], cover?: string, note?: string) => {
    if (songs.length === 0) return;
    items.push({
      id,
      type: "playlist",
      title,
      subtitle: `${songs.length} 首歌${note ? ` · ${note}` : ""}`,
      covers: pickShelfCovers(songs, cover),
      songs,
    });
  };

  add("pl-all", "全部歌曲", sources.songs);
  add("pl-favorites", "我喜欢的音乐", getBrowseSongs("favorites", sources));
  add("pl-recent", "最近播放", getBrowseSongs("recent", sources));
  add("pl-offline", "离线歌曲", sources.offlineSongs);

  sources.groups.forEach((group) => {
    if (group.id === "favorites" || group.id === "recent") return;
    const title = group.id === "daily" ? "每日推荐" : group.name;
    add(`pl-group-${group.id}`, title, group.songs ?? [], group.cover);
  });
  sources.customPlaylists.forEach((playlist) => {
    add(playlist.id, playlist.title, playlist.songs, playlist.cover);
  });
  sources.cloudPlaylists.forEach((playlist) => {
    items.push({
      id: `cloud-pl-${playlist.id}`,
      type: "playlist",
      title: playlist.name,
      subtitle: `${playlist.trackCount || 0} 首歌 · ${PLATFORM_NAMES[playlist.source] ?? playlist.source}`,
      covers: isRealCover(playlist.coverImgUrl) ? [playlist.coverImgUrl] : [],
      songs: [],
      cloudId: String(playlist.id),
      cloudSource: playlist.source,
    });
  });
  return items;
}

export function buildTrackItems(songs: Song[]): ShelfItem[] {
  return mergeSongs(songs).map((song, index) => ({
    id: `song-${song.id || index}`,
    type: "song",
    title: song.title,
    subtitle: [song.artist, song.album].filter(Boolean).join(" · "),
    covers: isRealCover(song.cover) ? [song.cover] : [],
    songs: [song],
    song,
  }));
}

export function filterShelfItems(items: ShelfItem[], query: string): ShelfItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter(
    (item) => item.title.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q)
  );
}

/** 本地自建歌单（数据管理页写入）；读不出来按没有处理 */
export function readCustomPlaylists(): CustomPlaylist[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem("vibe_custom_playlists_v1") ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return (parsed as CustomPlaylist[]).filter(
      (item) => item?.id && item.id !== "default-favorites" && Array.isArray(item.songs)
    );
  } catch {
    return [];
  }
}
