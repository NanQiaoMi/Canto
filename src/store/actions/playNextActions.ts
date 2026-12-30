import { useQueueStore } from "@/store/queueStore";
import type { Song } from "@/types/song";

/** 几首歌按顺序排在正在放的后面。什么都没在放就从第一首排起 */
export function playNextInOrder(songs: readonly Song[]): void {
  useQueueStore.setState(({ queue, currentIndex }) => {
    if (queue.length === 0) return { queue: [...songs], currentIndex: 0 };
    return { queue: queue.toSpliced(currentIndex + 1, 0, ...songs) };
  });
}
