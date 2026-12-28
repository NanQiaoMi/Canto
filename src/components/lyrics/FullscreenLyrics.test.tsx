import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAudioStore } from "@/store/audioStore";
import { useLyricSettingsStore } from "@/store/lyricSettingsStore";
import { usePlayerStore } from "@/store/playerStore";
import type { Song } from "@/types/song";
import { FullscreenLyrics } from "./FullscreenLyrics";

const clock = { currentTime: 12, duration: 240, isPlaying: true, isLoading: false };
vi.mock("@/hooks/usePlaybackClock", () => ({
  usePlaybackClock: (selector: (state: typeof clock) => unknown) => selector(clock),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/",
}));
vi.mock("./LyricSettingsPanel", () => ({
  LyricSettingsPanel: ({ isOpen }: { isOpen: boolean }) =>
    isOpen ? <div data-testid="lyric-settings-panel" /> : null,
}));

const LINES = "[00:01.00]一\n[00:05.50]二\n[00:10.00]三\n[00:15.00]四";

describe("FullscreenLyrics", () => {
  let host: HTMLDivElement;
  let root: Root;
  const onClose = vi.fn();
  const mount = (song: Partial<Song> = {}) => {
    usePlayerStore.setState({
      currentSong: {
        id: "1",
        title: "晴天",
        artist: "甲;乙",
        duration: 240,
        source: "local",
        ...song,
      },
    });
    return act(async () => root.render(<FullscreenLyrics onClose={onClose} />));
  };
  const button = (name: string) =>
    [...host.querySelectorAll("button")].find(
      (b) => b.getAttribute("aria-label") === name || b.textContent === name
    );
  const click = (el: Element | null | undefined) =>
    act(async () => el!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  const area = () => host.querySelector('[data-testid="fullscreen-lyrics-area"]');
  const lines = () => [...host.querySelectorAll<HTMLElement>("[data-lyric-line]")];
  const pressEscape = () =>
    act(async () => {
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
      );
    });

  beforeEach(() => {
    onClose.mockClear();
    usePlayerStore.setState(usePlayerStore.getInitialState(), true);
    useAudioStore.setState(useAudioStore.getInitialState(), true);
    useLyricSettingsStore.getState().resetSettings();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      }
    );
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("退出按钮和点空白处都能退出", async () => {
    await mount({ lyrics: LINES });
    await click(button("退出全屏歌词"));
    await click(area());
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("点某一句跳到那句，双击的第二下不当成退出", async () => {
    const seekTo = vi.spyOn(useAudioStore.getState(), "seekTo").mockImplementation(() => {});
    await mount({ lyrics: LINES });
    await click(lines()[1]);
    await click(area());
    expect(seekTo).toHaveBeenCalledWith(5.5);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("Esc 先收设置再退出，且不传给全局快捷键", async () => {
    const globalShortcut = vi.fn();
    window.addEventListener("keydown", globalShortcut);
    await mount({ lyrics: LINES });
    await click(button("歌词设置"));
    expect(host.querySelector('[data-testid="lyric-settings-panel"]')).not.toBeNull();
    await pressEscape();
    expect(host.querySelector('[data-testid="lyric-settings-panel"]')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    await pressEscape();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(globalShortcut).not.toHaveBeenCalled();
    window.removeEventListener("keydown", globalShortcut);
  });

  it("标出当前句；旧默认的白色不用，用户自己选的颜色照用", async () => {
    await mount({ lyrics: LINES });
    const active = () => lines().filter((line) => line.dataset.active === "true");
    expect(active().map((line) => line.textContent)).toEqual(["三"]);
    expect(active()[0].style.color).toBe("");
    expect(active()[0].style.textShadow).toBe("");
    await act(async () => useLyricSettingsStore.getState().setCurrentLineColor("#a855f7"));
    expect(active()[0].style.color).toBe("rgb(168, 85, 247)");
    expect(active()[0].style.textShadow).not.toBe("");
  });

  it("没有歌词时给出去处，点按钮不会退出", async () => {
    await mount();
    expect(host.textContent).toContain("这首歌还没有歌词");
    expect(host.textContent).toContain("晴天");
    expect(host.textContent).toContain("甲、乙");
    await click(button("搜索歌词"));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("有译文才给开关，打开后显示译文", async () => {
    await mount({ lyrics: LINES });
    expect(button("显示译文")).toBeUndefined();
    await mount({ lyrics: LINES, translationLyrics: "[00:01.00]One" });
    expect(host.textContent).not.toContain("One");
    await click(button("显示译文"));
    expect(host.textContent).toContain("One");
  });

  it("播放中几秒不动就收起控件，动一下再出现", async () => {
    vi.useFakeTimers();
    try {
      await mount({ lyrics: LINES });
      const screen = host.querySelector<HTMLElement>('[data-testid="fullscreen-lyrics"]')!;
      await act(async () => vi.advanceTimersByTime(3100));
      expect(screen.dataset.idle).toBe("true");
      await act(async () => window.dispatchEvent(new Event("pointermove")));
      expect(screen.dataset.idle).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });
});
