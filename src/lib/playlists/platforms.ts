import type { LxPlatform } from "@/lib/sources/lx/protocol";
import type { Song } from "@/types/song";

/** 能读公开歌单的平台 */
export type PlaylistPlatform = "netease" | "qq" | "kugou" | "kuwo";

export const PLAYLIST_PLATFORM_NAMES: Record<PlaylistPlatform, string> = {
  netease: "网易云",
  qq: "QQ 音乐",
  kugou: "酷狗",
  kuwo: "酷我",
};

export const LX_CODE: Record<PlaylistPlatform, LxPlatform> = {
  netease: "wy",
  qq: "tx",
  kugou: "kg",
  kuwo: "kw",
};

export interface FetchedPlaylist {
  platform: PlaylistPlatform;
  id: string;
  name: string;
  cover: string;
  /** 平台上写的歌曲数；可能比取到的多（下架、隐藏） */
  total: number;
  songs: Song[];
}

export interface PlaylistLink {
  platform: PlaylistPlatform;
  id: string;
}

const HOSTS: [string, PlaylistPlatform][] = [
  ["music.163.com", "netease"],
  ["163cn.tv", "netease"],
  ["y.qq.com", "qq"],
  ["kugou.com", "kugou"],
  ["kuwo.cn", "kuwo"],
];

export function platformOfHost(host: string): PlaylistPlatform | null {
  const name = host.toLowerCase();
  return HOSTS.find(([known]) => name === known || name.endsWith(`.${known}`))?.[1] ?? null;
}

/** 分享文字里常常夹着歌单名和提示语，只取其中的网址 */
export function findPlaylistUrl(text: string): URL | null {
  const found = text.match(/https?:\/\/[^\s"'<>，。）)】]+/i)?.[0] ?? "";
  try {
    const url = new URL(found);
    return platformOfHost(url.hostname) ? url : null;
  } catch {
    return null;
  }
}

/** 从歌单网址里认出平台和编号；短链接要先展开，这里返回 null */
export function parsePlaylistUrl(url: URL): PlaylistLink | null {
  const platform = platformOfHost(url.hostname);
  if (!platform) return null;
  // 网易云网页版把真正的地址写在 # 后面
  const full = `${url.pathname}${url.search}${url.hash}`;
  const patterns: Record<PlaylistPlatform, RegExp[]> = {
    netease: [/playlist\/(\d+)/, /playlist.*?[?&]id=(\d+)/],
    qq: [/playlist\/(\d+)/, /(?:taoge|playlist|playsquare).*?[?&]id=(\d+)/, /[?&]disstid=(\d+)/],
    kugou: [/special\/single\/(\d+)/, /plist\/list\/(\d+)/, /[?&]specialid=(\d+)/],
    kuwo: [/playlist(?:_detail)?\/(\d+)/, /playlist.*?[?&](?:pid|id)=(\d+)/],
  };
  for (const pattern of patterns[platform]) {
    const id = full.match(pattern)?.[1];
    if (id) return { platform, id };
  }
  return null;
}
