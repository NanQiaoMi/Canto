/**
 * 给洛雪源找歌用的公开搜索。洛雪脚本只管「拿编号换链接」，搜歌由播放器自己来；
 * 这里用各平台不登录就能用的搜索，结果带上平台自己的编号。
 */
import type { Song } from "@/types/song";
import type { LxPlatform } from "../protocol";
import { makeLxSongId } from "../songId";

const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36";
const TIMEOUT_MS = 6_000;
const DEFAULT_COVER = "/default-cover.svg";

type Json = Record<string, unknown>;
const list = (value: unknown): Json[] => (Array.isArray(value) ? (value as Json[]) : []);
const at = (value: unknown, ...path: string[]): unknown =>
  path.reduce<unknown>((node, key) => (node as Json | undefined)?.[key], value);
const text = (value: unknown): string => (value == null ? "" : String(value));

function clean(value: unknown): string {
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

async function load(url: string, init: RequestInit = {}): Promise<string> {
  const response = await fetch(url, {
    ...init,
    headers: { "User-Agent": USER_AGENT, ...init.headers },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
}

interface Found {
  id: string;
  extra?: string;
  title: unknown;
  artist: string;
  album: unknown;
  duration: number;
  cover?: string;
}

function toSong(platform: LxPlatform, item: Found): Song {
  return {
    id: makeLxSongId(platform, item.id, item.extra),
    title: clean(item.title),
    artist: clean(item.artist) || "未知歌手",
    album: clean(item.album),
    duration: Math.round(item.duration) || 0,
    cover: item.cover || DEFAULT_COVER,
    source: "lx_custom",
    audioUrl: "",
  };
}

const names = (value: unknown): string =>
  list(value)
    .map((singer) => clean(singer.name))
    .filter(Boolean)
    .join("/");

async function searchNetease(keyword: string, limit: number): Promise<Found[]> {
  const url = `https://music.163.com/api/cloudsearch/pc?s=${encodeURIComponent(keyword)}&type=1&offset=0&limit=${limit}`;
  const data = JSON.parse(await load(url, { headers: { Referer: "https://music.163.com" } }));
  return list(at(data, "result", "songs")).map((song) => ({
    id: text(song.id),
    title: song.name,
    artist: names(song.ar),
    album: at(song, "al", "name"),
    duration: Number(song.dt) / 1000,
    cover: text(at(song, "al", "picUrl")).replace(/^http:/, "https:"),
  }));
}

async function searchKuwo(keyword: string, limit: number): Promise<Found[]> {
  const url = `http://search.kuwo.cn/r.s?client=kt&all=${encodeURIComponent(keyword)}&pn=0&rn=${limit}&uid=794766028&ver=kwplayer_ar_9.2.2.1&vipver=1&show_copyright_off=1&newver=1&ft=music&cluster=0&strategy=2012&encoding=utf8&rformat=json&mobi=1&issubtitle=1`;
  const data = JSON.parse(await load(url));
  return list(data.abslist).map((song) => ({
    id: text(song.MUSICRID || song.DC_TARGETID).replace("MUSIC_", ""),
    title: song.SONGNAME || song.NAME,
    artist: clean(song.ARTIST).replace(/&/g, "/"),
    album: song.ALBUM,
    duration: Number(song.DURATION),
    cover: song.web_albumpic_short
      ? `https://img1.kuwo.cn/star/albumcover/${text(song.web_albumpic_short)}`
      : "",
  }));
}

async function searchKugou(keyword: string, limit: number): Promise<Found[]> {
  const url = `https://songsearch.kugou.com/song_search_v2?keyword=${encodeURIComponent(keyword)}&page=1&pagesize=${limit}&userid=0&clientver=&platform=WebFilter&filter=2&iscorrection=1&privilege_filter=0&area_code=1`;
  const data = JSON.parse(await load(url));
  return list(at(data, "data", "lists")).map((song) => ({
    id: text(song.FileHash),
    extra: text(song.AlbumID),
    title: song.SongName,
    artist: text(song.SingerName).replace(/、/g, "/"),
    album: song.AlbumName,
    duration: Number(song.Duration),
    cover: text(song.Image)
      .replace("{size}", "400")
      .replace(/^http:/, "https:"),
  }));
}

async function searchMigu(keyword: string, limit: number): Promise<Found[]> {
  const url = `https://app.u.nf.migu.cn/pc/resource/song/item/search/v1.0?text=${encodeURIComponent(keyword)}&pageNo=1&pageSize=${limit}`;
  const data = JSON.parse(await load(url));
  return list(data).map((song) => {
    const image = text(song.img3 || song.img2 || song.img1);
    return {
      id: text(song.songId),
      extra: text(song.copyrightId),
      title: song.songName,
      artist: names(song.singerList),
      album: song.album,
      duration: Number(song.duration),
      cover: image && !image.startsWith("http") ? `https://d.musicapp.migu.cn${image}` : image,
    };
  });
}

async function searchQq(keyword: string, limit: number): Promise<Found[]> {
  const body = JSON.stringify({
    comm: { ct: "11", cv: "14090508", v: "14090508", tmeAppID: "qqmusic", os_ver: "12" },
    req: {
      module: "music.search.SearchCgiService",
      method: "DoSearchForQQMusicMobile",
      param: {
        search_type: 0,
        query: keyword,
        page_num: 1,
        num_per_page: limit,
        highlight: 0,
        nqc_flag: 0,
        multi_zhida: 0,
        cat: 2,
        grp: 1,
        sin: 0,
        sem: 0,
      },
    },
  });
  const init = {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": "QQMusic 14090508(android 12)" },
    body,
  };
  const data = JSON.parse(await load("https://u.y.qq.com/cgi-bin/musicu.fcg", init));
  const songs = list(at(data, "req", "data", "body", "item_song"));
  if (songs.length > 0) {
    return songs.map((song) => ({
      id: text(song.mid),
      extra: text(at(song, "file", "media_mid")),
      title: song.name || song.title,
      artist: names(song.singer),
      album: at(song, "album", "name"),
      duration: Number(song.interval),
      cover: at(song, "album", "mid")
        ? `https://y.gtimg.cn/music/photo_new/T002R300x300M000${text(at(song, "album", "mid"))}.jpg`
        : "",
    }));
  }
  // 正式搜索偶尔不给结果，用搜索框的联想补几首；它不带专辑和时长
  const hint = `https://c.y.qq.com/splcloud/fcgi-bin/smartbox_new.fcg?format=json&key=${encodeURIComponent(keyword)}`;
  const hints = JSON.parse(await load(hint, { headers: { Referer: "https://y.qq.com/" } }));
  return list(at(hints, "data", "song", "itemlist")).map((song) => ({
    id: text(song.mid),
    title: song.name,
    artist: text(song.singer),
    album: "",
    duration: 0,
  }));
}

const SEARCHERS: Record<LxPlatform, (keyword: string, limit: number) => Promise<Found[]>> = {
  wy: searchNetease,
  tx: searchQq,
  kw: searchKuwo,
  kg: searchKugou,
  mg: searchMigu,
};

export async function searchLxPlatform(
  platform: LxPlatform,
  keyword: string,
  limit: number
): Promise<Song[]> {
  const found = await SEARCHERS[platform](keyword, limit);
  return found
    .filter((item) => item.id && clean(item.title))
    .slice(0, limit)
    .map((item) => toSong(platform, item));
}
