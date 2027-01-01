import { describe, expect, it, vi } from "vitest";
import { formatStorageBytes, useStorageAnalyticsStore } from "./useStorageAnalyticsStore";

const getStorageDetails = vi.hoisted(() => vi.fn());
vi.mock("@/services/localMusicStorage", () => ({ getStorageDetails }));
vi.mock("@/services/networkAudioCache", () => ({
  getCacheStats: async () => ({ count: 2, totalSizeBytes: 300 }),
}));

const details = {
  localMusicBytes: 1000,
  localMusicCount: 1,
  offlineAudioBytes: 0,
  offlineAudioCount: 0,
  coversBytes: 0,
  lyricsBytes: 0,
  indexedDbEstimateBytes: 0,
  totalUsageBytes: 1000,
  quotaBytes: 0,
  fileBytes: new Map([["a", 1000]]),
};

describe("useStorageAnalyticsStore", () => {
  it("should format bytes correctly", () => {
    expect(formatStorageBytes(0)).toBe("0 B");
    expect(formatStorageBytes(1024)).toBe("1 KB");
    expect(formatStorageBytes(1024 * 1024 * 5)).toBe("5.00 MB");
    expect(formatStorageBytes(1024 * 1024 * 1024 * 2.5)).toBe("2.50 GB");
  });

  it("把自动存下来的歌、歌单和记录也算进总数；正在算时又来，只补算一次", async () => {
    localStorage.clear();
    localStorage.setItem("ab", "歌单");
    getStorageDetails.mockResolvedValue(details);
    const { refreshAnalytics } = useStorageAnalyticsStore.getState();
    await Promise.all([refreshAnalytics(), refreshAnalytics(), refreshAnalytics()]);
    const { storageDetails, isAnalyzing, lastUpdated } = useStorageAnalyticsStore.getState();
    expect(storageDetails).toMatchObject({
      cacheCount: 2,
      cacheBytes: 300,
      savedBytes: 6,
      totalUsageBytes: 1306,
    });
    expect(isAnalyzing).toBe(false);
    expect(lastUpdated).toBeGreaterThan(0);
    expect(getStorageDetails.mock.calls.length).toBeLessThanOrEqual(2);
  });
});
