import type { Song } from "@/types/song";

export interface PickProgress<T> {
  /** 已经确认能放的，按原来的先后 */
  found: T[];
  /** 试过、放不了的数量 */
  failed: number;
}

interface PickOptions<T> {
  songOf: (item: T) => Song;
  canPlay: (song: Song, signal: AbortSignal) => Promise<boolean>;
  concurrency?: number;
  signal?: AbortSignal;
  onProgress?: (progress: PickProgress<T>) => void;
}

/** 按先后试，凑够 count 首能放的就停；放不了的由后面的补上。 */
export async function pickPlayable<T>(
  ordered: readonly T[],
  count: number,
  { songOf, canPlay, concurrency = 6, signal, onProgress }: PickOptions<T>
): Promise<PickProgress<T>> {
  const stop = new AbortController();
  const limited = signal ? AbortSignal.any([signal, stop.signal]) : stop.signal;
  const passed = new Map<number, T>();
  let next = 0;
  let failed = 0;
  const snapshot = (): PickProgress<T> => ({
    found: [...passed.entries()]
      .sort(([a], [b]) => a - b)
      .slice(0, count)
      .map(([, item]) => item),
    failed,
  });

  const work = async () => {
    while (!limited.aborted && passed.size < count && next < ordered.length) {
      const index = next++;
      const ok = await canPlay(songOf(ordered[index]), limited).catch(() => false);
      // 已经够数或被取消：半路停下的不算放不了
      if (limited.aborted) return;
      if (ok) passed.set(index, ordered[index]);
      else failed += 1;
      onProgress?.(snapshot());
      if (passed.size >= count) stop.abort();
    }
  };
  if (count > 0) await Promise.all(Array.from({ length: concurrency }, work));
  return snapshot();
}
