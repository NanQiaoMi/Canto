import { beforeEach, describe, expect, it, vi } from "vitest";
import { readSavedPlaylists, writeSavedPlaylists } from "@/lib/library/savedPlaylists";
import { useFavoritesStore } from "@/store/favoritesStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useToastStore } from "@/store/toastStore";
import { useOfflineDownloadStore } from "@/store/useOfflineDownloadStore";
import type { Song } from "@/types/song";
import { songCheck, startSongCheck, stopSongCheck, swapBadSongs } from "./songCheckActions";

const mocks = vi.hoisted(() => ({ canPlay: vi.fn(), findReplacement: vi.fn() }));
vi.mock("@/services/playability", () => ({
  canPlay: mocks.canPlay,
  forgetPlayability: vi.fn(),
}));
vi.mock("@/services/songReplacements", () => ({ findReplacement: mocks.findReplacement }));
vi.mock("@/services/localMusicStorage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/localMusicStorage")>()),
  getStoredMusicIds: async () => new Set(["here"]),
}));

const song = (id: string, source = "netease", audioUrl = ""): Song => ({
  id,
  title: id,
  artist: "甲",
  duration: 200,
  source,
  audioUrl,
});
const good = song("other", "kuwo");
const state = () => songCheck.get();

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  useToastStore.setState({ toasts: [] });
  useFavoritesStore.setState({ favorites: [] });
  useOfflineDownloadStore.setState({ offlineSongIds: new Set(["saved"]) });
  usePlaylistStore.setState({
    songs: [
      song("here", "local", "stored://here"),
      song("lost", "local", "stored://lost"),
      song("ok"),
      song("saved"),
    ],
  });
  writeSavedPlaylists([{ id: "p", title: "晚上", songs: [song("dead"), song("ok")] }]);
  mocks.canPlay.mockImplementation(async ({ id }: Song) => id !== "dead");
  mocks.findReplacement.mockResolvedValue(good);
});

describe("逐首试能不能放", () => {
  it("默认只试网上的，下载过的不试；放不了的只列出来，不自己换", async () => {
    await startSongCheck(false);
    expect(mocks.canPlay.mock.calls.map(([{ id }]) => id).sort()).toEqual(["dead", "ok"]);
    expect(state()).toMatchObject({ state: "done", done: 2, total: 2 });
    expect(state().bad).toMatchObject([{ song: { id: "dead" }, found: { id: "other" } }]);
    expect(readSavedPlaylists()[0].songs[0].id).toBe("dead");
  });

  it("点了才换，歌单里跟着换；撤销后又列回来", async () => {
    await startSongCheck(false);
    swapBadSongs(state().bad);
    expect(readSavedPlaylists()[0].songs.map(({ id }) => id)).toEqual(["other", "ok"]);
    expect(state().bad).toEqual([]);
    useToastStore.getState().toasts.at(-1)!.action!.run();
    expect(readSavedPlaylists()[0].songs.map(({ id }) => id)).toEqual(["dead", "ok"]);
    expect(state().bad).toHaveLength(1);
  });

  it("也看导入的文件时，找得出文件已经没了的", async () => {
    mocks.findReplacement.mockResolvedValue(null);
    await startSongCheck(true);
    expect(state().bad.map(({ song: { id }, found }) => [id, found])).toEqual([
      ["lost", null],
      ["dead", null],
    ]);
  });

  it("能停下，停下时正在试的不算放不了", async () => {
    mocks.canPlay.mockImplementation(async () => {
      stopSongCheck();
      return false;
    });
    await startSongCheck(false);
    expect(state()).toMatchObject({ state: "stopped", bad: [] });
  });

  it("没连上网就不试，免得全都说成放不了", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValueOnce(false);
    await startSongCheck(false);
    expect(mocks.canPlay).not.toHaveBeenCalled();
  });
});
