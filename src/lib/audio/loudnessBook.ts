import { createSignal } from "@/lib/state/signal";

const KEY = "canto_song_loudness";
/** 每首约 30 个字，五千首不到 200 KB；再多就丢掉最早量的，用到时重量一次 */
const MAX_SONGS = 5000;

let book: Map<string, number> | null = null;

/** 刚量好的一首；界面和播放线路跟着它更新 */
export const latestLoudness = createSignal<{ songId: string; loudness: number } | null>(null);

function open(): Map<string, number> {
  if (book) return book;
  book = new Map();
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    if (saved && typeof saved === "object")
      for (const [songId, loudness] of Object.entries(saved))
        if (Number.isFinite(loudness)) book.set(songId, loudness);
  } catch {
    // 读不出来就重新量
  }
  return book;
}

/** 这首歌有多响（LUFS）；没量过是 null */
export const loudnessOfSong = (songId: string): number | null => open().get(songId) ?? null;

/** 记下来，一首只量一次 */
export function rememberLoudness(songId: string, loudness: number): void {
  const songs = open();
  songs.set(songId, Math.round(loudness * 10) / 10);
  for (const oldest of songs.keys()) {
    if (songs.size <= MAX_SONGS) break;
    songs.delete(oldest);
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(songs)));
  } catch {
    // 存不下就只在这次打开里有效
  }
  latestLoudness.set({ songId, loudness: songs.get(songId)! });
}

/** 量过的歌里不偏不倚的那首有多响；一首都没量过是 null */
export function typicalLoudness(): number | null {
  const sorted = [...open().values()].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? null;
}
