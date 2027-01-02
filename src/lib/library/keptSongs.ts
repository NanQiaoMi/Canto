/** 收进曲库的网上的歌。只记歌名、歌手、封面地址和来源，不是下载，放的时候再去取 */
import { reportStorageDegraded } from "@/lib/storage/degradedNotifier";
import { isLocalSong } from "@/lib/search/onlineSearch";
import type { Song } from "@/types/song";
import { isPlaceholderCover } from "@/utils/placeholderCover";

export const KEPT_KEY = "canto_kept_songs_v1";
/** 再长就是整张图了，存不起 */
const MAX_COVER = 2048;

/** 网上的歌才能收；示例歌不算 */
export const isKeepable = (song: Song): boolean => !isLocalSong(song) && song.source !== "demo";

export function readKeptSongs(): Song[] {
  if (typeof window === "undefined") return [];
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEPT_KEY) ?? "[]");
    if (!Array.isArray(saved)) return [];
    return saved.filter((song): song is Song => Boolean(song?.id && song.title && song.source));
  } catch {
    return [];
  }
}

/** 上次写进去的是哪几首：没变就不写 */
let written: readonly Song[] = [];
const coverUrls = new Map<string, string>();

function coverOf({ id, cover }: Song): string | undefined {
  if (!cover || isPlaceholderCover(cover)) return undefined;
  if (cover.length <= MAX_COVER && !cover.startsWith("blob:")) {
    coverUrls.set(id, cover);
    return cover;
  }
  // 界面上换成了存在本机的整张图，存的还是原来的地址
  return coverUrls.get(id);
}

/** 平台给的播放地址过一阵就失效，留着反而放不了；网易云这一种是固定的 */
const lastingUrl = (url?: string) =>
  url?.includes("music.163.com/song/media/outer/url") ? url : undefined;

function toKept(song: Song): Song {
  const { id, title, artist, album, duration, source, format, addedAt, audioUrl } = song;
  return {
    ...{ id, title, artist, album, duration, source, format, addedAt },
    cover: coverOf(song),
    audioUrl: lastingUrl(audioUrl),
  };
}

/** 把曲库里网上的歌存下来。存不下返回 false，原来存的不动 */
export function writeKeptSongs(library: readonly Song[]): boolean {
  const kept = library.filter(isKeepable);
  if (kept.length === written.length && kept.every((song, i) => song === written[i])) return true;
  try {
    const text = JSON.stringify(kept.map(toKept));
    if (text !== localStorage.getItem(KEPT_KEY)) localStorage.setItem(KEPT_KEY, text);
  } catch {
    return false;
  }
  written = kept;
  return true;
}

/** 曲库变了就跟着存：改信息、换来源、拿掉和撤销都走这里 */
export function followLibrary(library: readonly Song[]): void {
  if (!writeKeptSongs(library)) reportStorageDegraded({ key: KEPT_KEY, reason: "quota" });
}

/** 读出来接在导入的歌后面。存到这台电脑上的那几首也在导入的记录里，只列一遍 */
export function withKeptSongs(imported: readonly Song[]): Song[] {
  const kept = readKeptSongs();
  for (const { id, cover } of kept) if (cover) coverUrls.set(id, cover);
  const ids = new Set(kept.map(({ id }) => id));
  written = kept;
  return [...imported.filter(({ id }) => !ids.has(id)), ...kept];
}
