/** 删下载的歌。一首的能撤销：文件还在手里，放回去就行；很多首的先问过再删 */
import { saveOfflineAudio, type OfflineAudioRecord } from "@/services/localMusicStorage";
import { useOfflineDownloadStore } from "@/store/useOfflineDownloadStore";
import { useStorageAnalyticsStore } from "@/store/useStorageAnalyticsStore";
import { showToast } from "./uiActions";
import { showUndo } from "./undoActions";

const store = () => useOfflineDownloadStore.getState();
const measure = () => useStorageAnalyticsStore.getState().refreshAnalytics();
const isThere = (id: string) => store().isSongOffline(id);

export async function deleteDownload(record: OfflineAudioRecord): Promise<void> {
  await store().deleteOfflineSong(record.songId);
  if (isThere(record.songId)) {
    showToast("没删掉，再试一次", "error");
    return;
  }
  void measure();
  showUndo(`删掉了下载的《${record.title}》`, () => {
    void saveOfflineAudio(record).then(
      async () => {
        await store().loadOfflineRecords();
        void measure();
      },
      () => showToast("没放回去，要重新下载", "error")
    );
  });
}

export async function deleteDownloads(records: OfflineAudioRecord[]): Promise<void> {
  if (records.length === store().offlineRecords.length) await store().clearAllOffline();
  else for (const { songId } of records) await store().deleteOfflineSong(songId);
  const left = records.filter(({ songId }) => isThere(songId)).length;
  void measure();
  if (left > 0) showToast(`${left} 首没删掉，再试一次`, "error");
  else showToast(`删掉了 ${records.length} 首下载的歌`, "success");
}
