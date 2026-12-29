/** 各平台公开的榜单，不登录也能读。一家没回应不影响别家。 */
import {
  at,
  fromQqSong,
  list,
  load,
  toSong,
  type Found,
} from "@/lib/sources/lx/server/platformData";
import type { Song } from "@/types/song";
import { LX_CODE, type PlaylistPlatform } from "../platforms";
import { fromKugouSong, fromKuwoSong, readNetease } from "./publicPlaylists";

const SIZE = 60;
const FRESH_MS = 30 * 60_000;

export interface Chart {
  name: string;
  songs: Song[];
}

const qqChart = (topid: number) => async (): Promise<Found[]> => {
  const body = JSON.stringify({
    comm: { ct: 24, cv: 0 },
    req: {
      module: "musicToplist.ToplistInfoServer",
      method: "GetDetail",
      param: { topid, offset: 0, num: SIZE, period: "" },
    },
  });
  const init = { method: "POST", headers: { Referer: "https://y.qq.com/" }, body };
  const data = JSON.parse(await load("https://u.y.qq.com/cgi-bin/musicu.fcg", init));
  return list(at(data, "req", "data", "songInfoList")).map(fromQqSong);
};

const CHARTS: { name: string; platform: PlaylistPlatform; read: () => Promise<Found[]> }[] = [
  {
    name: "网易云热歌榜",
    platform: "netease",
    read: async () => (await readNetease("3778678", "", SIZE)).songs,
  },
  {
    name: "网易云新歌榜",
    platform: "netease",
    read: async () => (await readNetease("3779629", "", SIZE)).songs,
  },
  { name: "QQ 音乐热歌榜", platform: "qq", read: qqChart(26) },
  { name: "QQ 音乐新歌榜", platform: "qq", read: qqChart(27) },
  {
    name: "酷狗 TOP500 榜",
    platform: "kugou",
    read: async () => {
      const url = `http://mobilecdnbj.kugou.com/api/v3/rank/song?rankid=8888&page=1&pagesize=${SIZE}`;
      return list(at(JSON.parse(await load(url)), "data", "info")).map(fromKugouSong);
    },
  },
  {
    name: "酷我热歌榜",
    platform: "kuwo",
    read: async () => {
      const url = `http://kbangserver.kuwo.cn/ksong.s?from=pc&fmt=json&pn=0&rn=${SIZE}&type=bang&data=content&id=16&show_copyright_off=0&pcmp4=1&isbang=1`;
      return list(JSON.parse(await load(url)).musiclist).map(fromKuwoSong);
    },
  },
];

const cache = new Map<string, { at: number; songs: Song[] }>();

export async function readCharts(now = Date.now()): Promise<{ charts: Chart[]; failed: string[] }> {
  const charts: Chart[] = [];
  const failed: string[] = [];
  const results = await Promise.allSettled(
    CHARTS.map(async ({ name, platform, read }) => {
      const saved = cache.get(name);
      if (saved && now - saved.at < FRESH_MS) return saved.songs;
      const songs = (await read())
        .filter((song) => song.id && song.title)
        .slice(0, SIZE)
        .map((song) => toSong(LX_CODE[platform], song));
      if (songs.length === 0) throw new Error("榜单是空的");
      cache.set(name, { at: now, songs });
      return songs;
    })
  );
  results.forEach((result, index) => {
    const { name } = CHARTS[index];
    if (result.status === "fulfilled") charts.push({ name, songs: result.value });
    else failed.push(name);
  });
  return { charts, failed };
}
