import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getStoredMusic: vi.fn() }));
vi.mock("@/services/localMusicStorage", () => ({ getStoredMusic: mocks.getStoredMusic }));

import { useRestoreLocalSongDetails } from "./useRestoreLocalSongDetails";
import { usePlaybackRuntimeStore } from "@/store/playbackRuntimeStore";
import { usePlayerStore } from "@/store/playerStore";

const song = {
  id: "s1",
  title: "本地歌",
  artist: "歌手",
  album: "专辑",
  cover: "/default-cover.svg",
  audioUrl: "stored://s1",
  source: "local",
  duration: 60,
};

const Probe = () => {
  useRestoreLocalSongDetails();
  return null;
};

describe("useRestoreLocalSongDetails", () => {
  let root: Root;

  beforeEach(() => {
    mocks.getStoredMusic.mockReset();
    mocks.getStoredMusic.mockResolvedValue({
      lyrics: "[00:01.00]第一句",
      coverData: "data:image/png;base64,AAA",
    });
    usePlaybackRuntimeStore.getState().reset();
    root = createRoot(document.createElement("div"));
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    usePlayerStore.getState().setCurrentSong(null);
  });

  it("brings back lyrics and cover of a restored local song, reading the library once", async () => {
    usePlayerStore.getState().setCurrentSong(song);
    await act(async () => root.render(<Probe />));

    expect(usePlayerStore.getState().currentSong).toMatchObject({
      lyrics: "[00:01.00]第一句",
      cover: "data:image/png;base64,AAA",
    });

    // 同一首歌被重新设为「没有歌词」的副本时（如点主界面封面），从记住的结果补回
    await act(async () => usePlayerStore.getState().setCurrentSong({ ...song }));
    expect(usePlayerStore.getState().currentSong?.lyrics).toBe("[00:01.00]第一句");
    expect(mocks.getStoredMusic).toHaveBeenCalledTimes(1);
  });

  it("keeps existing lyrics and ignores online songs", async () => {
    await act(async () => root.render(<Probe />));
    await act(async () => usePlayerStore.getState().setCurrentSong({ ...song, lyrics: "已有" }));
    expect(usePlayerStore.getState().currentSong?.lyrics).toBe("已有");

    mocks.getStoredMusic.mockClear();
    await act(async () =>
      usePlayerStore
        .getState()
        .setCurrentSong({ ...song, id: "n1", source: "netease", audioUrl: "https://x/y.mp3" })
    );
    expect(mocks.getStoredMusic).not.toHaveBeenCalled();
  });

  it("does not loop when the library has nothing to add", async () => {
    mocks.getStoredMusic.mockResolvedValue(null);
    usePlayerStore.getState().setCurrentSong(song);
    await act(async () => root.render(<Probe />));
    expect(mocks.getStoredMusic).toHaveBeenCalledTimes(1);
    expect(usePlayerStore.getState().currentSong?.lyrics).toBeUndefined();
  });
});
