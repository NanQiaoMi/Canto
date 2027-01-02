/** 读各平台公开接口时共用的小工具 */
import type { Song } from "@/types/song";
import type { LxPlatform } from "../protocol";
import { makeLxSongId } from "../songId";

const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36";
const TIMEOUT_MS = 6_000;
const DEFAULT_COVER = "/default-cover.svg";

export type Json = Record<string, unknown>;
export const list = (value: unknown): Json[] => (Array.isArray(value) ? (value as Json[]) : []);
export const at = (value: unknown, ...path: string[]): unknown =>
  path.reduce<unknown>((node, key) => (node as Json | undefined)?.[key], value);
export const text = (value: unknown): string => (value == null ? "" : String(value));

export function clean(value: unknown): string {
  return text(value)
    .replace(/<\/?em>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&(#39|apos);/g, "'")
    .replace(/&amp;/g, "&")
    .trim();
}

export async function load(url: string, init: RequestInit = {}): Promise<string> {
  const response = await fetch(url, {
    ...init,
    headers: { "User-Agent": USER_AGENT, ...init.headers },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
}

/** 各平台返回的歌先整理成这个样子 */
export interface Found {
  id: string;
  extra?: string;
  title: unknown;
  artist: string;
  album: unknown;
  duration: number;
  cover?: string;
}

export function toSong(platform: LxPlatform, item: Found): Song {
  return {
    id: makeLxSongId(platform, item.id, item.extra),
    title: clean(item.title),
    artist: clean(item.artist) || "未知歌手",
    album: clean(item.album),
    duration: Math.round(item.duration) || 0,
    cover: item.cover?.replace(/^http:/, "https:") || DEFAULT_COVER,
    source: "lx_custom",
    audioUrl: "",
  };
}

export const names = (value: unknown): string =>
  list(value)
    .map((singer) => clean(singer.name))
    .filter(Boolean)
    .join("/");

/** QQ 音乐的歌曲对象在搜索、歌单、榜单里是同一种结构 */
export const fromQqSong = (song: Json): Found => ({
  id: text(song.mid),
  extra: text(at(song, "file", "media_mid")),
  title: song.name || song.title,
  artist: names(song.singer),
  album: at(song, "album", "name"),
  duration: Number(song.interval),
  cover: at(song, "album", "mid")
    ? `https://y.gtimg.cn/music/photo_new/T002R300x300M000${text(at(song, "album", "mid"))}.jpg`
    : "",
});

/** 网易云的歌曲对象（新版字段） */
export const fromNeteaseSong = (song: Json): Found => ({
  id: text(song.id),
  title: song.name,
  artist: names(song.ar),
  album: at(song, "al", "name"),
  duration: Number(song.dt) / 1000,
  cover: text(at(song, "al", "picUrl")).replace(/^http:/, "https:"),
});
