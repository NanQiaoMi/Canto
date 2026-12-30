import { beforeEach, describe, expect, it, vi } from "vitest";
import { readSavedPlaylists, writeSavedPlaylists } from "@/lib/library/savedPlaylists";
import { useFavoritesStore } from "@/store/favoritesStore";
import { usePlayerStore } from "@/store/playerStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useQueueStore } from "@/store/queueStore";
import { useToastStore } from "@/store/toastStore";
import type { Song } from "@/types/song";
import { createPlaceholderCover } from "@/utils/placeholderCover";
import { editSong, editSongs } from "./songEditActions";

const disk = vi.hoisted(() => new Map<string, Record<string, unknown>>());
const saveMusicFile = vi.hoisted(() => vi.fn());
vi.mock("@/services/localMusicStorage", () => ({
  getStoredMusic: async (id: string) => disk.get(id),
  saveMusicFile,
}));
vi.mock("@/services/coverCache", () => ({ deleteCoverFromCache: async () => undefined }));

const song = (id: string, more: Partial<Song> = {}): Song => ({
  id,
  title: id,
  artist: "甲",
  duration: 200,
  source: "local",
  audioUrl: `stored://${id}`,
  ...more,
});
const PHOTO = `data:image/jpeg;base64,${"A".repeat(20000)}`;
const [a, b] = [song("a", { cover: createPlaceholderCover("a", "甲") }), song("b")];
const toast = () => useToastStore.getState().toasts.at(-1)!;
const inLibrary = (id: string) => usePlaylistStore.getState().songs.find((s) => s.id === id)!;

beforeEach(() => {
  localStorage.clear();
  disk.clear();
  for (const { id, title, artist } of [a, b]) disk.set(id, { id, title, artist, fileData: "x" });
  saveMusicFile.mockReset().mockImplementation(async (record: { id: string }) => {
    disk.set(record.id, record);
  });
  useToastStore.setState({ toasts: [] });
  usePlaylistStore.setState({ songs: [a, b], filteredSongs: [], recentPlayed: [a] });
  useQueueStore.setState({ queue: [b, a], currentIndex: 1 });
  useFavoritesStore.setState({ favorites: [a] });
  usePlayerStore.setState({ currentSong: { ...a, lyrics: "放着的" } });
  writeSavedPlaylists([{ id: "p", title: "晚上", songs: [a, b] }]);
});

describe("改歌曲信息", () => {
  it("曲库、最近、接着放、喜欢的歌、歌单和正在放的一起改，撤销时一起改回来", async () => {
    const titles = () => [
      inLibrary("a").title,
      usePlaylistStore.getState().recentPlayed[0].title,
      useQueueStore.getState().queue[1].title,
      useFavoritesStore.getState().favorites[0].title,
      readSavedPlaylists()[0].songs[0].title,
      usePlayerStore.getState().currentSong!.title,
    ];
    expect(editSongs([a], () => ({ title: "新名" }))).toBe(1);
    expect(new Set(titles())).toEqual(new Set(["新名"]));
    expect(usePlayerStore.getState().currentSong!.lyrics).toBe("放着的");
    await vi.waitFor(() => expect(disk.get("a")!.title).toBe("新名"));
    expect(disk.get("a")!.fileData).toBe("x");

    toast().action!.run();
    expect(new Set(titles())).toEqual(new Set(["a"]));
    await vi.waitFor(() => expect(disk.get("a")!.title).toBe("a"));
  });

  it("自动画的封面跟着新歌名重画，但不当成真封面存", async () => {
    await editSong("a", { title: "新名" });
    expect(inLibrary("a").cover).toBe(createPlaceholderCover("新名", "甲"));
    expect(disk.get("a")!.coverData).toBeUndefined();
  });

  it("自己选的大封面存进记录，歌单里不存大图和歌词", async () => {
    await editSong("a", { cover: PHOTO, lyrics: "[00:01.00]一" });
    expect(disk.get("a")).toMatchObject({ coverData: PHOTO, lyrics: "[00:01.00]一" });
    expect(localStorage.length).toBeGreaterThan(0);
    expect(JSON.stringify(readSavedPlaylists())).not.toContain("AAAA");
    expect(JSON.stringify(readSavedPlaylists())).not.toContain("00:01");
  });

  it("几首一起改只算真的变了的；一首都没变就什么也不说", () => {
    usePlaylistStore.setState({ songs: [a, { ...b, artist: "乙" }] });
    expect(editSongs(usePlaylistStore.getState().songs, () => ({ artist: "乙" }))).toBe(1);
    expect(toast().message).toBe("《a》改好了");
    useToastStore.setState({ toasts: [] });
    expect(editSongs(usePlaylistStore.getState().songs, () => ({ artist: "乙" }))).toBe(0);
    expect(useToastStore.getState().toasts).toEqual([]);
  });

  it("没存进去时说会变回来、怎么办", async () => {
    saveMusicFile.mockRejectedValue(new Error("满了"));
    expect(await editSong("a", { title: "新名" })).toBe(false);
    expect(toast().message).toContain("《新名》没存进去，刷新后会变回来");
    expect(toast().message).toContain("「存储」");
  });
});
