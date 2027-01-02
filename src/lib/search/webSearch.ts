import type { OnlinePlaylistResult } from "@/app/api/playlist/search/route";
import type { Song } from "@/types/song";

/** 全网搜歌能选的地方；取值和存档里的一致，不能改名 */
export type SearchPlace = "all" | "netease" | "qq" | "kugou" | "kuwo" | "migu" | "lx_custom";
export type SearchMode = "songs" | "playlists";
export type SearchQuality = "all" | "24bit" | "flac";
export type SearchSort = "index" | "title" | "artist" | "album" | "duration";

export const SEARCH_PLACES: readonly (readonly [SearchPlace, string])[] = [
  ["all", "全部平台"],
  ["netease", "网易云"],
  ["qq", "QQ 音乐"],
  ["kugou", "酷狗"],
  ["kuwo", "酷我"],
  ["migu", "咪咕"],
  ["lx_custom", "洛雪源"],
];

export const placeName = (place: SearchPlace): string =>
  SEARCH_PLACES.find(([id]) => id === place)?.[1] ?? place;

/** 搜不了的原因：要登录、要开洛雪源、这个平台接不上、这个平台不能搜歌单 */
export type SearchBlock = "login" | "lx" | "closed" | "no-playlists" | null;

export interface SearchAccess {
  netease: boolean;
  qq: boolean;
  kugou: boolean;
  kuwo: boolean;
  lx: boolean;
}

export function blockOf(place: SearchPlace, mode: SearchMode, can: SearchAccess): SearchBlock {
  if (place === "migu") return "closed";
  if (mode === "playlists") {
    // 搜歌单的接口只接了这两家
    if (place === "all") return can.netease || can.qq ? null : "login";
    if (place !== "netease" && place !== "qq") return "no-playlists";
    return can[place] ? null : "login";
  }
  if (place === "all") return Object.values(can).some(Boolean) ? null : "login";
  if (place === "lx_custom") return can.lx ? null : "lx";
  return can[place] ? null : "login";
}

export class SearchHttpError extends Error {
  constructor(readonly status: number) {
    super(`Search failed: ${status}`);
  }
}

const SONG_PATHS: Partial<Record<SearchPlace, string>> = {
  netease: "/api/search",
  qq: "/api/qq/search",
  kugou: "/api/kugou/search",
  kuwo: "/api/kuwo/search",
};

async function getJson(url: string, headers: HeadersInit, signal: AbortSignal) {
  const response = await fetch(url, { headers, signal });
  if (!response.ok) throw new SearchHttpError(response.status);
  return response.json();
}

/** 只问一个平台 */
export async function searchPlaceSongs(
  place: SearchPlace,
  query: string,
  cookie: string,
  signal: AbortSignal
): Promise<Song[]> {
  const url = `${SONG_PATHS[place]}?keywords=${encodeURIComponent(query)}&limit=100`;
  const data = await getJson(url, cookie ? { [`x-${place}-cookie`]: cookie } : {}, signal);
  return Array.isArray(data.songs) ? data.songs : [];
}

export async function searchWebPlaylists(
  place: SearchPlace,
  query: string,
  cookies: { netease: string; qq: string },
  signal: AbortSignal
): Promise<OnlinePlaylistResult[]> {
  const headers: Record<string, string> = {};
  if (cookies.netease) headers["x-netease-cookie"] = cookies.netease;
  if (cookies.qq) headers["x-qq-cookie"] = cookies.qq;
  const url = `/api/playlist/search?keywords=${encodeURIComponent(query)}&limit=60&source=${place}`;
  const data = await getJson(url, headers, signal);
  return Array.isArray(data.playlists) ? data.playlists : [];
}

const isHighRes = ({ title, album }: Song) => /24\s?bit|hi-?res|master/i.test(`${title} ${album}`);
const isLossless = (song: Song) => song.format === "flac" || isHighRes(song);

/** 结果里有没有写明音质的歌；一首都没有，筛选就没有意义 */
export const hasQualityMarks = (songs: Song[]): boolean => songs.some(isLossless);

export function arrangeResults(
  songs: Song[],
  quality: SearchQuality,
  sort: SearchSort,
  order: "asc" | "desc"
): Song[] {
  const kept =
    quality === "all" ? songs : songs.filter(quality === "24bit" ? isHighRes : isLossless);
  if (sort === "index") return kept;
  const turn = order === "asc" ? 1 : -1;
  return [...kept].sort(
    (a, b) =>
      turn *
      (sort === "duration"
        ? (a.duration || 0) - (b.duration || 0)
        : (a[sort] ?? "").localeCompare(b[sort] ?? "", "zh"))
  );
}
