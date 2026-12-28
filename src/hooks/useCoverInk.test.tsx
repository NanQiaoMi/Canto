import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePlayerStore } from "@/store/playerStore";
import { usePanelStore } from "@/store/panelStore";
import { useUiShellStore } from "@/store/uiShellStore";
import type { Song } from "@/types/song";
import { useCoverInk } from "./useCoverInk";
import { useShownSong } from "./useShownSong";

const mocks = vi.hoisted(() => ({ extract: vi.fn() }));
vi.mock("@/utils/colorExtractor", async (original) => ({
  ...(await original<typeof import("@/utils/colorExtractor")>()),
  extractCoverInk: mocks.extract,
}));

const song = (id: string): Song => ({
  id,
  title: id,
  artist: "",
  duration: 1,
  source: "local",
  cover: `${id}.jpg`,
});

function Probe() {
  useCoverInk();
  return <p>{useShownSong()?.title}</p>;
}

describe("useCoverInk song hand-over", () => {
  let host: HTMLDivElement;
  let root: Root;
  const start = vi.fn((update: () => void) => {
    update();
    const done = Promise.resolve();
    return { ready: done, finished: done, skipTransition: vi.fn() };
  });
  const play = (next: Song) => act(async () => usePlayerStore.setState({ currentSong: next }));

  beforeEach(async () => {
    start.mockClear();
    mocks.extract.mockReset().mockResolvedValue(null);
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    Object.assign(document, { startViewTransition: start });
    usePanelStore.getState().closeAllPanels();
    useUiShellStore.setState({ currentView: "home" });
    usePlayerStore.setState({ currentSong: song("one") });
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root.render(<Probe />));
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    Reflect.deleteProperty(document, "startViewTransition");
    vi.unstubAllGlobals();
  });

  it("wipes to the next song once its colours are ready", async () => {
    let ready: (value: null) => void = () => undefined;
    mocks.extract.mockReturnValue(new Promise((resolve) => (ready = resolve)));
    await play(song("two"));
    expect(host.textContent).toBe("one");
    await act(async () => ready(null));
    expect(start).toHaveBeenCalledTimes(1);
    expect(host.textContent).toBe("two");
  });

  it("does not wait for colours longer than the limit", async () => {
    vi.useFakeTimers();
    mocks.extract.mockReturnValue(new Promise(() => undefined));
    await play(song("two"));
    await act(async () => vi.advanceTimersByTimeAsync(300));
    vi.useRealTimers();
    expect(host.textContent).toBe("two");
  });

  it("switches directly under panels, in the visualizer and for updates of the same song", async () => {
    await play({ ...song("one"), title: "renamed" });
    expect(host.textContent).toBe("renamed");
    await act(async () => usePanelStore.getState().openPanel("eq"));
    await play(song("two"));
    expect(host.textContent).toBe("two");
    await act(async () => usePanelStore.getState().closePanel("eq"));
    await act(async () => useUiShellStore.setState({ currentView: "visualization" }));
    await play(song("three"));
    expect(host.textContent).toBe("three");
    expect(start).not.toHaveBeenCalled();
  });
});
