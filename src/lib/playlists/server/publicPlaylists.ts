/** 不登录就能读的歌单。歌曲编号带着平台，由洛雪脚本或同名匹配去取播放链接。 */
import { neteaseWeApiRequest } from "@/lib/netease/request";
import {
  at,
  clean,
  fromNeteaseSong,
  fromQqSong,
  list,
  load,
  text,
  toSong,
  type Found,
  type Json,
} from "@/lib/sources/lx/server/platformData";
import {
  LX_CODE,
  findPlaylistUrl,
  parsePlaylistUrl,
  platformOfHost,
  type FetchedPlaylist,
  type PlaylistLink,
  type PlaylistPlatform,
} from "../platforms";

/** 一次最多导入这么多首，歌单存在浏览器里，再多就放不下了 */
export const MAX_PLAYLIST_SONGS = 2000;

export class PlaylistError extends Error {}

interface RawPlaylist {
  name: string;
  cover: string;
  total: number;
  songs: Found[];
}

/** 按页取，取到够数或某页空了为止 */
async function readPages(
  total: number,
  size: number,
  read: (offset: number) => Promise<Found[]>
): Promise<Found[]> {
  const wanted = Math.min(total, MAX_PLAYLIST_SONGS);
  const songs: Found[] = [];
  for (let offset = 0; offset < wanted; offset += size) {
    const page = await read(offset);
    if (page.length === 0) break;
    songs.push(...page);
  }
  return songs;
}

export async function readNetease(
  id: string,
  cookie = "",
  limit = MAX_PLAYLIST_SONGS
): Promise<RawPlaylist> {
  const detail = await neteaseWeApiRequest(
    "/api/v6/playlist/detail",
    { id, n: 0, s: 0 },
    { cookie }
  );
  const playlist = detail.body?.playlist as Json | undefined;
  if (!playlist) throw new PlaylistError("网易云没有给出这个歌单，可能是私密的或已删除");
  const ids = list(playlist.trackIds)
    .slice(0, limit)
    .map((track) => text(track.id));
  const songs = await readPages(ids.length, 400, async (offset) => {
    const c = JSON.stringify(
      ids
        .slice(offset, Math.min(offset + 400, MAX_PLAYLIST_SONGS))
        .map((songId) => ({ id: songId }))
    );
    const page = await neteaseWeApiRequest("/api/v3/song/detail", { c }, { cookie });
    return list(page.body?.songs).map(fromNeteaseSong);
  });
  return {
    name: text(playlist.name),
    cover: text(playlist.coverImgUrl),
    total: Number(playlist.trackCount) || ids.length,
    songs,
  };
}

async function readQqPage(id: string, offset: number, cookie: string): Promise<Json> {
  const body = JSON.stringify({
    comm: { ct: 24, cv: 0 },
    req: {
      module: "music.srfDissInfo.aiDissInfo",
      method: "uniform_get_Dissinfo",
      param: {
        disstid: Number(id),
        enc_host_uin: "",
        tag: 1,
        userinfo: 1,
        song_begin: offset,
        song_num: 300,
      },
    },
  });
  const headers: Record<string, string> = { Referer: "https://y.qq.com/" };
  if (cookie) headers.Cookie = cookie;
  const init = { method: "POST", headers, body };
  return JSON.parse(await load("https://u.y.qq.com/cgi-bin/musicu.fcg", init));
}

export async function readQq(id: string, cookie = ""): Promise<RawPlaylist> {
  const first = await readQqPage(id, 0, cookie);
  const info = at(first, "req", "data", "dirinfo");
  const total = Number(at(first, "req", "data", "total_song_num")) || 0;
  const songsOf = (page: Json) => list(at(page, "req", "data", "songlist")).map(fromQqSong);
  if (!text(at(info, "title")))
    throw new PlaylistError("QQ 音乐没有给出这个歌单，可能是私密的或已删除");
  const songs = await readPages(total, 300, async (offset) =>
    songsOf(offset === 0 ? first : await readQqPage(id, offset, cookie))
  );
  return { name: text(at(info, "title")), cover: text(at(info, "picurl")), total, songs };
}

export function fromKugouSong(song: Json): Found {
  // 歌单里只有「歌手 - 歌名」一个字段
  const [singer, ...rest] = text(song.filename).split(" - ");
  return {
    id: text(song.hash),
    extra: text(song.album_id),
    title: song.songname || rest.join(" - ") || singer,
    artist: (rest.length > 0 ? singer : text(song.singername)).replace(/、/g, "/"),
    album: song.album_name || song.remark,
    duration: Number(song.duration),
    cover: text(at(song, "trans_param", "union_cover")).replace("{size}", "400"),
  };
}

async function readKugou(id: string): Promise<RawPlaylist> {
  const root = "http://mobilecdnbj.kugou.com/api/v3/special";
  const info = at(JSON.parse(await load(`${root}/info?specialid=${id}`)), "data");
  if (!text(at(info, "specialname"))) throw new PlaylistError("酷狗没有给出这个歌单，可能已删除");
  const total = Number(at(info, "songcount")) || 0;
  const songs = await readPages(total, 300, async (offset) => {
    const page = offset / 300 + 1;
    const url = `${root}/song?specialid=${id}&page=${page}&pagesize=300&version=9108&area_code=1`;
    return list(at(JSON.parse(await load(url)), "data", "info")).map(fromKugouSong);
  });
  const cover = text(at(info, "imgurl")).replace("{size}", "400");
  return { name: text(at(info, "specialname")), cover, total, songs };
}

export function fromKuwoSong(song: Json): Found {
  return {
    id: text(song.id),
    title: song.name,
    artist: clean(song.artist).replace(/&/g, "/"),
    album: song.album,
    duration: Number(song.duration),
    cover: text(song.albumpic),
  };
}

async function readKuwo(id: string): Promise<RawPlaylist> {
  const read = async (page: number): Promise<Json> =>
    JSON.parse(
      await load(
        `http://nplserver.kuwo.cn/pl.svc?op=getlistinfo&pid=${id}&pn=${page}&rn=500&encode=utf8&keyset=pl2012&vipver=MUSIC_9.1.1.2_BCS2&newver=1`
      )
    );
  const first = await read(0);
  const total = Number(first.total) || 0;
  if (!text(first.title) || total === 0)
    throw new PlaylistError("酷我没有给出这个歌单，可能已删除");
  const songs = await readPages(total, 500, async (offset) =>
    list((offset === 0 ? first : await read(offset / 500)).musiclist).map(fromKuwoSong)
  );
  return { name: text(first.title), cover: text(first.pic), total, songs };
}

const READERS: Record<PlaylistPlatform, (id: string) => Promise<RawPlaylist>> = {
  netease: readNetease,
  qq: readQq,
  kugou: readKugou,
  kuwo: readKuwo,
};

export async function readPublicPlaylist({ platform, id }: PlaylistLink): Promise<FetchedPlaylist> {
  const { songs, name, cover, total } = await READERS[platform](id);
  return {
    platform,
    id,
    name: clean(name),
    cover: cover.replace(/^http:/, "https:"),
    total,
    songs: songs
      .filter((song) => song.id && clean(song.title))
      .map((song) => toSong(LX_CODE[platform], song)),
  };
}

/** 展开分享用的短链接。每一跳都必须还在这几个平台的网站里。 */
export async function resolvePlaylistLink(shared: string): Promise<PlaylistLink> {
  let url = findPlaylistUrl(shared);
  if (!url) throw new PlaylistError("没认出歌单链接，支持网易云、QQ 音乐、酷狗和酷我");
  for (let hop = 0; hop < 5; hop++) {
    const link = parsePlaylistUrl(url);
    if (link) return link;
    const response = await fetch(url, {
      redirect: "manual",
      cache: "no-store",
      headers: { "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)" },
      signal: AbortSignal.timeout(6_000),
    });
    const next = response.headers.get("location");
    if (!next) break;
    const target: URL = new URL(next, url);
    if (!/^https?:$/.test(target.protocol) || !platformOfHost(target.hostname)) break;
    url = target;
  }
  throw new PlaylistError("这个链接不是歌单，或者平台换了写法；请在歌单页点分享，复制链接再试");
}
