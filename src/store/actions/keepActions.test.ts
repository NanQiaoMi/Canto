import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isKeepable, KEPT_KEY, readKeptSongs } from "@/lib/library/keptSongs";
import { createBackupV5, keysForBackupType, restoreBackupV5 } from "@/lib/storage/backupSchema";
import { rehydrateRegisteredStores } from "@/lib/storage/rehydrateRegisteredStores";
import { usePlaylistStore } from "@/store/playlistStore";
import { useToastStore } from "@/store/toastStore";
import type { Song } from "@/types/song";
import { keepSongs } from "./keepActions";
import { removeFromLibrary } from "./libraryActions";
import { editSongs } from "./songEditActions";

const disk = vi.hoisted(() => ({ records: [] as { id: string }[], removed: [] as string[] }));
vi.mock("@/services/pendingRemovals", () => ({
  markForRemoval: vi.fn(),
  keepAfterAll: vi.fn(),
  removeNow: async (ids: string[]) => {
    disk.removed.push(...ids);
    return 0;
  },
  readLibraryRecords: async () => disk.records,
}));
vi.mock("@/services/coverCache", () => ({
  getCoverFromCache: vi.fn().mockResolvedValue(null),
  saveCoverToCache: vi.fn().mockResolvedValue(undefined),
  deleteCoverFromCache: vi.fn().mockResolvedValue(undefined),
}));

const net = (id: string, more: Partial<Song> = {}): Song => ({
  id,
  title: `歌${id}`,
  artist: "甲",
  duration: 200,
  cover: `https://img.example.com/${id}.jpg`,
  source: "qq",
  audioUrl: `https://cdn.example.com/${id}.mp3?expires=1`,
  lyrics: "很长的歌词",
  ...more,
});
const record = (id: string) => ({
  id,
  title: `导入${id}`,
  artist: "乙",
  duration: 100,
  addedAt: 1,
});
const library = () => usePlaylistStore.getState().songs;
const ids = () => library().map(({ id }) => id);
const toast = () => useToastStore.getState().toasts.at(-1)!;
/** 相当于刷新页面 */
const reload = () => {
  usePlaylistStore.setState({ songs: [], filteredSongs: [], libraryLoadStatus: "idle" });
  return usePlaylistStore.getState().initializePlaylist();
};

beforeEach(async () => {
  localStorage.clear();
  useToastStore.setState({ toasts: [] });
  disk.records = [record("a")];
  disk.removed.length = 0;
  await reload();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("收进曲库", () => {
  it("刷新后还在，歌词和会过期的播放地址不存", async () => {
    expect(keepSongs([net("1"), net("2")])).toBe(true);
    expect(ids()).toEqual(["a", "1", "2"]);
    await reload();
    expect(ids()).toEqual(["a", "1", "2"]);
    const [, song] = library();
    expect(song).toMatchObject({ title: "歌1", source: "qq", cover: net("1").cover });
    expect(song.addedAt).toBeGreaterThan(0);
    expect(song.audioUrl).toBeUndefined();
    expect(song.lyrics).toBeUndefined();
  });

  it("曲库还没读出来时不存，原来收的不会被冲掉", async () => {
    keepSongs([net("1")]);
    usePlaylistStore.setState({ songs: [], filteredSongs: [], libraryLoadStatus: "loading" });
    expect(keepSongs([net("2")])).toBe(false);
    usePlaylistStore.setState({ songs: [], libraryLoadStatus: "error" });
    expect(readKeptSongs().map(({ id }) => id)).toEqual(["1"]);
  });

  it("本来就在的不重复，说清楚收了几首；导入的歌和示例歌不收", () => {
    keepSongs([net("1")]);
    keepSongs([net("1"), net("2"), net("2")]);
    expect(toast().message).toBe("收进曲库 1 首，2 首本来就在");
    keepSongs([net("1")]);
    expect(toast().message).toBe("这首本来就在曲库里");
    expect(ids()).toEqual(["a", "1", "2"]);
    expect(isKeepable(net("x", { source: "local" }))).toBe(false);
    expect(isKeepable(net("x", { source: "demo" }))).toBe(false);
  });

  it("撤销后曲库和存着的都回到原样；示例歌让开过的也回来", async () => {
    disk.records = [];
    await reload();
    const before = ids();
    expect(before.length).toBeGreaterThan(0);
    keepSongs([net("1")]);
    expect(ids()).toEqual(["1"]);
    toast().action!.run();
    expect(ids()).toEqual(before);
    expect(readKeptSongs()).toEqual([]);
  });

  it("拿掉后刷新不再出现，撤销又回来；改了歌名也存下", async () => {
    vi.useFakeTimers();
    keepSongs([net("1"), net("2")]);
    removeFromLibrary(library()[1]);
    expect(readKeptSongs().map(({ id }) => id)).toEqual(["2"]);
    toast().action!.run();
    expect(readKeptSongs().map(({ id }) => id)).toEqual(["1", "2"]);
    editSongs([library()[1]], () => ({ title: "新名" }));
    expect(readKeptSongs()[0].title).toBe("新名");
    // 在这台电脑上存过的那份也要删，不然会当成导入的歌冒出来
    removeFromLibrary(library()[2]);
    vi.advanceTimersByTime(6000);
    expect(disk.removed).toContain("2");
  });

  it("存到这台电脑上的那首只列一遍，还算网上的歌", async () => {
    keepSongs([net("1")]);
    disk.records = [record("a"), record("1")];
    await reload();
    expect(ids()).toEqual(["a", "1"]);
    expect(library()[1].source).toBe("qq");
  });

  it("封面换成本机的整张图后，存的还是原来的地址", () => {
    keepSongs([net("1")]);
    const big = `data:image/jpeg;base64,${"A".repeat(9000)}`;
    usePlaylistStore.getState().updateSong("1", { cover: big });
    expect(readKeptSongs()[0].cover).toBe(net("1").cover);
  });

  it("备份里带着，恢复后马上回到曲库", async () => {
    keepSongs([net("1")]);
    const backup = createBackupV5(localStorage, keysForBackupType("full"), "full");
    removeFromLibrary(library()[1]);
    expect(ids()).toEqual(["a"]);
    const { restored } = restoreBackupV5(backup, localStorage);
    expect(restored).toContain(KEPT_KEY);
    await rehydrateRegisteredStores([KEPT_KEY]);
    expect(ids()).toEqual(["a", "1"]);
  });

  it("空间满了就说没收进去，什么都不动", () => {
    keepSongs([net("1")]);
    const saved = localStorage.getItem(KEPT_KEY);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("quota", "QuotaExceededError");
    });
    expect(keepSongs([net("2")])).toBe(false);
    expect(toast().message).toContain("空间满了");
    expect(ids()).toEqual(["a", "1"]);
    expect(localStorage.getItem(KEPT_KEY)).toBe(saved);
  });
});
