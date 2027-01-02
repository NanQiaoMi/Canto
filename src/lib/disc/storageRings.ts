/** 占用空间的唱片：一类一圈，圈的宽窄就是占了多少。画在 100×100 里 */

export const STORAGE_LABEL_RADIUS = 20;
const EDGE = 49;
/** 比这还少就画不出来了，只写字 */
export const MIN_SHARE = 0.01;

export interface StorageRing {
  id: string;
  /** 圈的中线和粗细，直接给 stroke 用 */
  radius: number;
  width: number;
}

export function storageRings(parts: readonly { id: string; bytes: number }[]): StorageRing[] {
  const total = parts.reduce((sum, { bytes }) => sum + bytes, 0);
  const shown = parts.filter(({ bytes }) => total > 0 && bytes / total >= MIN_SHARE);
  const shownTotal = shown.reduce((sum, { bytes }) => sum + bytes, 0);
  let inner = STORAGE_LABEL_RADIUS;
  return shown.map(({ id, bytes }) => {
    const width = (bytes / shownTotal) * (EDGE - STORAGE_LABEL_RADIUS);
    inner += width;
    return { id, radius: inner - width / 2, width };
  });
}

/** 数字前面留空格，「不到 1%」前面不留 */
export const usedText = (bytes: number, total: number): string => {
  const text = shareText(bytes, total);
  return /^\d/.test(text) ? `已用 ${text}` : `已用${text}`;
};

export const shareText = (bytes: number, total: number): string => {
  if (bytes <= 0 || total <= 0) return "没有";
  const share = bytes / total;
  return share < MIN_SHARE ? "不到 1%" : `${Math.round(share * 100)}%`;
};
