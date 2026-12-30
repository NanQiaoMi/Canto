import { useListeningJournalStore } from "@/store/listeningJournalStore";
import { useQueueStore } from "@/store/queueStore";

/** 清空「几点放了什么」。听歌时长、写过的话、排行和成就不动 */
export function clearPlayRecords(): void {
  useQueueStore.getState().clearHistory();
  useListeningJournalStore.setState({ eventsByDate: {} });
}
