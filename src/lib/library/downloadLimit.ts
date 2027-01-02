const KEY = "canto_download_limit";
const DEFAULT = 3;

const clamp = (limit: number) => Math.max(1, Math.min(5, Math.round(limit)));

/** 同时下几首 */
export function readDownloadLimit(): number {
  if (typeof window === "undefined") return DEFAULT;
  try {
    return clamp(Number(localStorage.getItem(KEY)) || DEFAULT);
  } catch {
    return DEFAULT;
  }
}

export function saveDownloadLimit(limit: number): number {
  try {
    localStorage.setItem(KEY, String(clamp(limit)));
  } catch {
    // 记不下来，这次打开里照样有效
  }
  return clamp(limit);
}
