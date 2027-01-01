/**
 * 歌单、记录、设置和备份占了多少。它们在 localStorage 里，浏览器报的用量不含这一块。
 * 浏览器存纯英文每个字一个字节，带中文的整条每个字两个字节。
 */
const sizeOf = (text: string): number =>
  // eslint-disable-next-line no-control-regex
  /[^\u0000-\u00ff]/.test(text) ? text.length * 2 : text.length;

export function readSavedBytes(): number {
  if (typeof window === "undefined") return 0;
  try {
    let bytes = 0;
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (key !== null) bytes += sizeOf(key) + sizeOf(localStorage.getItem(key) ?? "");
    }
    return bytes;
  } catch {
    return 0;
  }
}
