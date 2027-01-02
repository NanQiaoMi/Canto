import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { visualPack } from "@/lib/visualization/visualPack";
import { useAudioStore } from "@/store/audioStore";
import { useFavoritesStore } from "@/store/favoritesStore";
import { usePanelStore } from "@/store/panelStore";
import { usePlayerStore } from "@/store/playerStore";
import { useUiShellStore } from "@/store/uiShellStore";
import type { Song } from "@/types/song";
import { PlayerStage } from "./PlayerStage";

const song: Song = {
  id: "a",
  title: "Track A",
  artist: "Artist;B",
  duration: 180,
  source: "local",
  lyrics: "[00:01.00]one\n[00:02.00]two\n[00:03.00]three\n[00:04.00]four",
};

describe("PlayerStage", () => {
  let host: HTMLDivElement;
  let root: Root;
  const render = () => act(async () => root.render(<PlayerStage />));
  const button = (name: string) =>
    [...host.querySelectorAll("button")].find((b) => b.textContent === name);
  const click = (el: Element | null | undefined) =>
    act(async () => el!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  const isFullscreen = () => useUiShellStore.getState().fullscreenSurface === "lyrics";

  beforeEach(() => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      }
    );
    useAudioStore.setState(useAudioStore.getInitialState(), true);
    usePlayerStore.setState({ ...usePlayerStore.getInitialState(), currentSong: song }, true);
    useFavoritesStore.setState({ favorites: [] });
    useUiShellStore.setState({ currentView: "player", fullscreenSurface: "none" });
    usePanelStore.getState().closeAllPanels();
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    visualPack.set(false);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("shows the song and keeps every action reachable", async () => {
    await render();
    expect(host.querySelector("h1")?.textContent).toBe("Track A");
    expect(host.textContent).toContain("Artist、B");
    await click(button("喜欢"));
    expect(useFavoritesStore.getState().favorites.map((item) => item.id)).toEqual(["a"]);
    expect(button("已喜欢")).toBeDefined();
    await click(button("均衡器"));
    expect(usePanelStore.getState().panels.eq).toBe(true);
    await click(button("歌词设置"));
    expect(usePanelStore.getState().panels.lyricSettings).toBe(true);
    await click(button("更多"));
    expect(button("情绪标记")).toBeDefined();
    expect(button("歌曲故事")).toBeDefined();
    await click(button("歌词海报"));
    expect(usePanelStore.getState().panels.share).toBe(true);
    expect(button("可视化")).toBeUndefined();
    await act(async () => visualPack.set(true));
    await click(button("可视化"));
    expect(useUiShellStore.getState().currentView).toBe("visualization");
  });

  it("opens fullscreen lyrics from blank space only, not from a line", async () => {
    const seekTo = vi.spyOn(useAudioStore.getState(), "seekTo").mockImplementation(() => {});
    await render();
    await click(host.querySelectorAll("[data-lyric-line]")[1]);
    expect(seekTo).toHaveBeenCalledWith(2);
    expect(isFullscreen()).toBe(false);
    await click(host.querySelector('[data-testid="player-lyrics-area"]'));
    expect(isFullscreen()).toBe(true);
  });

  it("explains raw media errors in Chinese and can dismiss them", async () => {
    useAudioStore.setState({
      error: { type: "load", message: "MEDIA_ELEMENT_ERROR: Format error", timestamp: 1 },
    });
    await render();
    const text = host.querySelector('[role="alert"]')?.textContent ?? "";
    expect(text).toContain("这首歌的音频无法播放");
    expect(text).not.toContain("MEDIA_ELEMENT");
    await click(button("关闭"));
    expect(useAudioStore.getState().error).toBeNull();
  });

  it("points to the library when nothing is playing", async () => {
    usePlayerStore.setState({ currentSong: null });
    await render();
    expect(host.querySelector('a[href="/data-manager"]')).not.toBeNull();
    expect(button("均衡器")).toBeUndefined();
  });
});
