import { create } from "zustand";
import { getStorageDetails, type StorageDetailResult } from "@/services/localMusicStorage";
import { getCacheStats } from "@/services/networkAudioCache";
import { readSavedBytes } from "@/lib/storage/savedBytes";

export interface StorageDetails extends StorageDetailResult {
  /** 放过一次自动存下来的 */
  cacheBytes: number;
  cacheCount: number;
  /** 歌单、记录、设置和备份。浏览器报的用量不含这一块 */
  savedBytes: number;
}

interface StorageAnalyticsState {
  storageDetails: StorageDetails;
  isAnalyzing: boolean;
  /** 0 是还没算过 */
  lastUpdated: number;
  refreshAnalytics: () => Promise<void>;
}

export const formatStorageBytes = (bytes: number): string => {
  if (bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(i > 1 ? 2 : 0)} ${units[i]}`;
};

let running: Promise<void> | null = null;
let isStale = false;

export const useStorageAnalyticsStore = create<StorageAnalyticsState>((set) => {
  const measure = async () => {
    set({ isAnalyzing: true });
    try {
      const [details, cache] = await Promise.all([getStorageDetails(), getCacheStats()]);
      const savedBytes = readSavedBytes();
      set({
        storageDetails: {
          ...details,
          cacheBytes: cache.totalSizeBytes,
          cacheCount: cache.count,
          savedBytes,
          totalUsageBytes:
            savedBytes +
            Math.max(
              details.totalUsageBytes,
              details.localMusicBytes +
                details.offlineAudioBytes +
                details.coversBytes +
                details.lyricsBytes +
                cache.totalSizeBytes
            ),
        },
        lastUpdated: Date.now(),
      });
    } catch (error) {
      console.error("Failed to measure storage:", error);
    } finally {
      set({ isAnalyzing: false });
    }
  };

  return {
    storageDetails: {
      localMusicBytes: 0,
      localMusicCount: 0,
      offlineAudioBytes: 0,
      offlineAudioCount: 0,
      coversBytes: 0,
      lyricsBytes: 0,
      indexedDbEstimateBytes: 0,
      totalUsageBytes: 0,
      quotaBytes: 0,
      fileBytes: new Map(),
      cacheBytes: 0,
      cacheCount: 0,
      savedBytes: 0,
    },
    isAnalyzing: false,
    lastUpdated: 0,

    /** 算一次要把每个文件过一遍：正在算的时候又来，只在算完后补一次 */
    refreshAnalytics: () => {
      isStale = true;
      running ??= (async () => {
        while (isStale) {
          isStale = false;
          await measure();
        }
        running = null;
      })();
      return running;
    },
  };
});
