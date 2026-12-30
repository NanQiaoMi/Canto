import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useKeyboardShortcuts, validateShortcutMap } from "./useKeyboardShortcuts";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import { usePlaybackRuntimeStore } from "@/store/playbackRuntimeStore";
import { useKeyboardShortcutsStore } from "@/store/keyboardShortcutsStore";
import { useFavoritesStore } from "@/store/favoritesStore";
import { usePanelStore } from "@/store/panelStore";
import { isFavoriteSong } from "@/store/actions/serviceActions";
import { useToastStore } from "@/store/toastStore";

const Probe = () => {
  useKeyboardShortcuts();
  return null;
};

describe("useKeyboardShortcuts isPlaying consumer", () => {
  let container: HTMLDivElement;
  let root: Root | undefined;

  beforeEach(async () => {
    useKeyboardShortcutsStore.getState().resetAll();
    usePlayerStore.setState({
      currentSong: {
        id: "shortcut-song",
        title: "Shortcut",
        artist: "Mimi",
        duration: 120,
        source: "local",
        audioUrl: "file:///shortcut.mp3",
      },
    });
    useAudioStore.setState({ isPlaying: false });
    usePlaybackRuntimeStore.getState().reset();

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => root?.render(<Probe />));
  });

  afterEach(async () => {
    await act(async () => root?.unmount());
    container.remove();
    usePlayerStore.setState({ currentSong: null });
    useAudioStore.setState({ isPlaying: false });
    usePlaybackRuntimeStore.getState().reset();
  });

  it("toggles runtime play intent without reading the audioStore isPlaying mirror", async () => {
    usePlaybackRuntimeStore
      .getState()
      .requestPlayback("shortcut-song", "file:///shortcut.mp3", true);
    // 兼容投影与真实播放态短暂不一致时，快捷键仍以 runtime 意图为准。
    useAudioStore.setState({ isPlaying: false });

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    });

    expect(usePlaybackRuntimeStore.getState().shouldPlay).toBe(false);
    expect(useAudioStore.getState().isPlaying).toBe(false);
  });

  const press = (init: KeyboardEventInit) =>
    act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, ...init }));
    });
  const lastToast = () => useToastStore.getState().toasts.at(-1)?.message;

  it("Ctrl+D really toggles the favorite", async () => {
    useFavoritesStore.setState(useFavoritesStore.getInitialState(), true);
    await press({ key: "d", ctrlKey: true });
    expect(isFavoriteSong("shortcut-song")).toBe(true);
    expect(lastToast()).toContain("喜欢《");
    await press({ key: "d", ctrlKey: true });
    expect(isFavoriteSong("shortcut-song")).toBe(false);
    expect(lastToast()).toContain("不再喜欢《");
  });

  it("Ctrl+K opens search and follows a custom binding", async () => {
    usePanelStore.getState().closePanel("search");
    await press({ key: "k", ctrlKey: true });
    expect(usePanelStore.getState().panels.search).toBe(true);

    usePanelStore.getState().closePanel("search");
    useKeyboardShortcutsStore.getState().setBinding("open-search", ["Ctrl+Shift+F"]);
    await press({ key: "k", ctrlKey: true });
    expect(usePanelStore.getState().panels.search).toBe(false);
    await press({ key: "F", ctrlKey: true, shiftKey: true });
    expect(usePanelStore.getState().panels.search).toBe(true);
    usePanelStore.getState().closePanel("search");
  });

  it("ships defaults without conflicts and detects clashes inside multi-key bindings", () => {
    const { defaults, setBinding } = useKeyboardShortcutsStore.getState();
    expect(
      validateShortcutMap(Object.fromEntries(defaults.map((d) => [d.id, d.keys]))).conflicts
    ).toEqual([]);
    expect(validateShortcutMap({ a: ["Q", "Ctrl+L"], b: ["ctrl+l"] }).conflicts).toEqual([
      ["a", "b"],
    ]);
    expect(setBinding("play-pause", ["ctrl+k"]).conflicts).toEqual(["全局搜索"]);
  });
});
