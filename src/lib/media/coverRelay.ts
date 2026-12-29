/** 音乐平台放封面的图床。只有它们能走中转，别的网址一律不取 */
const COVER_HOSTS = ["gtimg.cn", "qpic.cn", "music.126.net", "kugou.com", "kuwo.cn", "migu.cn"];

export function isCoverHost(url: string): boolean {
  try {
    const { protocol, hostname, port, username } = new URL(url);
    return (
      protocol === "https:" &&
      !port &&
      !username &&
      COVER_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`))
    );
  } catch {
    return false;
  }
}

/** 有的图床（QQ 音乐）不让网页读像素，取色和刻唱片时改走本站；不能中转的返回 null */
export const relayedCover = (url: string): string | null =>
  isCoverHost(url) ? `/api/cover?url=${encodeURIComponent(url)}` : null;
