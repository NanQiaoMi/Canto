/** 能撤销的操作。撤销只在提示还在的 5 秒里有效，不落盘。 */
import { restoreCleared, restoreSong } from "@/lib/queue/queueActions";
import { usePlayerStore } from "@/store/playerStore";
import { useQueueStore } from "@/store/queueStore";
import { useToastStore } from "@/store/toastStore";

const UNDO_MS = 5000;

/** 说一句做了什么，旁边带「撤销」 */
export function showUndo(message: string, undo: () => void): void {
  const action = { label: "撤销", run: undo };
  useToastStore.getState().showToast(message, "info", UNDO_MS, { action });
}

export function removeFromQueueWithUndo(index: number): void {
  const { queue, currentIndex, removeFromQueue } = useQueueStore.getState();
  const song = queue[index];
  if (!song) return;
  removeFromQueue(index);
  const after = useQueueStore.getState().currentIndex;
  showUndo(`已移除《${song.title}》`, () => {
    useQueueStore.setState((state) =>
      restoreSong(state, song, index, index === currentIndex && state.currentIndex === after)
    );
  });
}

export function clearQueueWithUndo(): void {
  const { queue, currentIndex, clearQueue } = useQueueStore.getState();
  if (queue.length === 0) return;
  clearQueue();
  showUndo(`已清空，共 ${queue.length} 首`, () => {
    const playingId = usePlayerStore.getState().currentSong?.id;
    useQueueStore.setState((state) => restoreCleared(state, { queue, currentIndex }, playingId));
  });
}
