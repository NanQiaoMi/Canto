/** 用网页版 Cookie 读 QQ 音乐账号。QQ 不认这个 Cookie 就算没登录，不猜会员等级。 */
import { at, list, load, text } from "@/lib/sources/lx/server/platformData";

export interface QqPlaylist {
  id: string;
  name: string;
  coverImgUrl: string;
  trackCount: number;
  isHeart: boolean;
}

export interface QqAccount {
  userId: string;
  nickname: string;
  avatarUrl: string;
  liked: QqPlaylist | null;
}

/** Cookie 里的 QQ 号，微信登录时是 wxuin；前面可能带 o 和 0 */
export function readQqUin(cookie: string): string {
  const pick = (name: string) => cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`))?.[1] ?? "";
  return (pick("uin") || pick("wxuin") || pick("qqmusic_uin"))
    .replace(/\D/g, "")
    .replace(/^0+/, "");
}

const get = async (url: string, cookie: string): Promise<unknown> =>
  JSON.parse(await load(url, { headers: { Referer: "https://y.qq.com/", Cookie: cookie } }));

/** 返回 null 表示 QQ 不认这份 Cookie；网络出错会抛出，不能当成没登录 */
export async function readQqAccount(cookie: string): Promise<QqAccount | null> {
  const uin = readQqUin(cookie);
  if (!uin) return null;
  const home = await get(
    `https://c.y.qq.com/rsc/fcgi-bin/fcg_get_profile_homepage.fcg?cid=205360838&userid=${uin}&reqfrom=1&format=json`,
    cookie
  );
  const nickname = text(at(home, "data", "creator", "nick"));
  if (at(home, "code") !== 0 || !nickname) return null;
  const liked = list(at(home, "data", "mymusic")).find((item) => text(item.title).includes("喜欢"));
  return {
    userId: uin,
    nickname,
    avatarUrl: text(at(home, "data", "creator", "headpic")).replace(/^http:/, "https:"),
    liked:
      liked && text(liked.id)
        ? {
            id: text(liked.id),
            name: "我喜欢",
            coverImgUrl: text(liked.picurl),
            trackCount: Number(liked.num0) || 0,
            isHeart: true,
          }
        : null,
  };
}

/** 我喜欢、自建和收藏的歌单 */
export async function readQqPlaylists(cookie: string): Promise<QqPlaylist[] | null> {
  const account = await readQqAccount(cookie);
  if (!account) return null;
  const [created, collected] = await Promise.all([
    get(
      `https://c.y.qq.com/rsc/fcgi-bin/fcg_user_created_diss?hostuin=${account.userId}&sin=0&size=300&format=json&inCharset=utf8&outCharset=utf-8`,
      cookie
    ),
    get(
      `https://c.y.qq.com/fav/fcgi-bin/fcg_get_profile_order_asset.fcg?ct=20&cid=205360956&userid=${account.userId}&reqtype=3&sin=0&ein=300&format=json`,
      cookie
    ).catch(() => null),
  ]);
  const own = list(at(created, "data", "disslist")).map((item) => ({
    id: text(item.tid),
    name: text(item.diss_name),
    coverImgUrl: text(item.diss_cover),
    trackCount: Number(item.song_cnt) || 0,
    isHeart: false,
  }));
  const saved = list(at(collected, "data", "cdlist")).map((item) => ({
    id: text(item.dissid),
    name: text(item.dissname),
    coverImgUrl: text(item.logo),
    trackCount: Number(item.songnum) || 0,
    isHeart: false,
  }));
  const seen = new Set<string>();
  return [...(account.liked ? [account.liked] : []), ...own, ...saved]
    .filter(({ id }) => id && id !== "0" && !seen.has(id) && seen.add(id))
    .map((item) => ({ ...item, coverImgUrl: item.coverImgUrl.replace(/^http:/, "https:") }));
}
