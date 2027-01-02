/**
 * 分清「能放」和「放的是这首歌」。平台对收费歌常常不报错，而是给一小段提示音或试听。
 */

/** 酷我对收费歌一律返回这个 11 秒的提示音 */
const PLACEHOLDER_FILES = /\/588957081\.\w+(?:[?#]|$)/;

export const isPlaceholderUrl = (url: string): boolean => PLACEHOLDER_FILES.test(url);

/** 从读几个字节的回应里得出整个文件多大；对方没说就返回 0 */
export function totalBytesOf(response: Response): number {
  const total = response.headers.get("content-range")?.match(/\/(\d+)$/)?.[1];
  if (total) return Number(total);
  return response.status === 200 ? Number(response.headers.get("content-length")) || 0 : 0;
}

/** 平均每秒不到这么多比特，装不下整首歌（最省的 AAC 也有 48k） */
const MIN_BITRATE = 36_000;
const UNKNOWN_LENGTH_MIN_BYTES = 300_000;

/** 文件太小，只可能是片段。不知道大小时不下结论。 */
export function isClip(bytes: number, seconds = 0): boolean {
  if (bytes <= 0) return false;
  if (seconds <= 0) return bytes < UNKNOWN_LENGTH_MIN_BYTES;
  return seconds >= 60 && (bytes * 8) / seconds < MIN_BITRATE;
}
