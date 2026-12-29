import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readSavedPlaylists, writeSavedPlaylists } from "@/lib/library/savedPlaylists";
import { songKey } from "@/lib/library/songSwaps";
import { useFavoritesStore } from "@/store/favoritesStore";
import { usePlayerStore } from "@/store/playerStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useQueueStore } from "@/store/queueStore";
import { useToastStore } from "@/store/toastStore";
import type { Song } from "@/types/song";
import { changeLibrary, removeFromLibrary } from "./libraryActions";

const removed = vi.hoisted(() => [] as string[]);
vi.mock("@/services/pendingRemovals", () => ({
  markForRemoval: vi.fn(),
  keepAfterAll: vi.fn(),
  removeNow: async (ids: string[]) => {
    removed.push(...ids);
    return 0;
  },
  readLibraryRecords: async () => [],
}));

const local = (id: string): Song => ({
  id,
  title: id,
  artist: "甲",
  duration: 200,
  source: "local",
  audioUrl: `stored://${id}`,
});
const online: Song = { ...local("n"), source: "qq", audioUrl: "" };
const [a, b, c] = ["a", "b", "c"].map(local);
const ids = (songs: Song[]) => songs.map(({ id }) => id).join("");
const everywhere = () => ({
  library: ids(usePlaylistStore.getState().songs),
  queue: ids(useQueueStore.getState().queue),
  favorites: ids(useFavoritesStore.getState().favorites),
  playlist: ids(readSavedPlaylists()[0].songs),
});
const undo = () => useToastStore.getState().toasts.at(-1)!.action!.run();

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  removed.length = 0;
  useToastStore.setState({ toasts: [] });
  usePlaylistStore.setState({ songs: [a, b, c, online], filteredSongs: [], recentPlayed: [] });
  useQueueStore.setState({ queue: [a, b, c, online], currentIndex: 2 });
  useFavoritesStore.setState({ favorites: [b, online] });
  usePlayerStore.setState({ currentSong: c });
  writeSavedPlaylists([{ id: "p", title: "晚上", songs: [b, c, online] }]);
});
afterEach(() => vi.useRealTimers());

describe("从曲库拿掉歌", () => {
  it("重复的换成留下的那份，歌单、喜欢的歌和接着放一起改，正在放的位置不变", () => {
    changeLibrary(new Map([[songKey(b), a]]), "拿掉 1 首");
    expect(everywhere()).toEqual({
      library: "acn",
      queue: "acn",
      favorites: "an",
      playlist: "acn",
    });
    expect(useQueueStore.getState().currentIndex).toBe(1);
    expect(removed).toEqual([]);
    vi.advanceTimersByTime(5000);
    expect(removed).toEqual(["b"]);
  });

  it("5 秒内撤销，全部回到原样，文件也不删", () => {
    const before = everywhere();
    changeLibrary(new Map([[songKey(b), null]]), "拿掉 1 首");
    expect(everywhere().playlist).toBe("cn");
    undo();
    expect(everywhere()).toEqual(before);
    expect(useQueueStore.getState().currentIndex).toBe(2);
    vi.advanceTimersByTime(6000);
    expect(removed).toEqual([]);
  });

  it("网上的歌只从曲库里拿掉，歌单里还在", () => {
    removeFromLibrary(online);
    expect(everywhere()).toEqual({
      library: "abc",
      queue: "abcn",
      favorites: "bn",
      playlist: "bcn",
    });
  });

  it("正在放的那首留在接着放里，放完为止", () => {
    removeFromLibrary(c);
    expect(everywhere()).toMatchObject({ library: "abn", queue: "abcn", playlist: "bn" });
  });

  it("歌单存不下时什么都不动", () => {
    const before = everywhere();
    const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("满了");
    });
    expect(changeLibrary(new Map([[songKey(b), null]]), "拿掉 1 首")).toBe(false);
    full.mockRestore();
    expect(everywhere()).toEqual(before);
  });
});
