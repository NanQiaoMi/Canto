import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setHydrationStatus } from "@/lib/hydrationStatus";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useQueueStore } from "@/store/queueStore";
import { useToastStore } from "@/store/toastStore";
import { useUiShellStore } from "@/store/uiShellStore";
import type { Song } from "@/types/song";
import { HomeStage } from "./HomeStage";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/",
}));

const songs: Song[] = Array.from({ length: 8 }, (_, i) => ({
  id: `s${i}`,
  title: `Track ${i}`,
  artist: "A;B",
  duration: 100,
  source: "local",
  cover: `https://example.com/${i}.jpg`,
  audioUrl: `file:///${i}.mp3`,
}));

describe("HomeStage", () => {
  let host: HTMLDivElement;
  let root: Root;
  const render = () => act(async () => root.render(<HomeStage />));
  const heading = () => host.querySelector("h1")?.textContent;
  const row = () => host.querySelector("section");
  const upcoming = () => [...(row()?.querySelectorAll("button") ?? [])].map((b) => b.textContent);
  const click = (el: Element | null | undefined) =>
    act(async () => el?.dispatchEvent(new MouseEvent("click", { bubbles: true })));

  beforeEach(() => {
    usePlaylistStore.setState(usePlaylistStore.getInitialState(), true);
    useQueueStore.setState(useQueueStore.getInitialState(), true);
    usePlayerStore.setState(usePlayerStore.getInitialState(), true);
    useAudioStore.setState(useAudioStore.getInitialState(), true);
    useUiShellStore.setState({ currentView: "home" });
    setHydrationStatus("ready");
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    setHydrationStatus("idle");
  });

  const playing = (index: number, loopMode: "none" | "all" | "shuffle") => {
    useQueueStore.setState({ queue: songs, currentIndex: index });
    usePlayerStore.setState({ currentSong: songs[index], loopMode });
  };

  it("shows the current song and the five songs that really come next", async () => {
    playing(1, "all");
    await render();
    expect(heading()).toBe("Track 1");
    expect(host.textContent).toContain("A、B");
    expect(row()?.getAttribute("aria-label")).toBe("接着放");
    expect(upcoming()).toEqual(["Track 2", "Track 3", "Track 4", "Track 5", "Track 6"]);
  });

  it("wraps around only when the list loops", async () => {
    playing(7, "all");
    await render();
    expect(upcoming()[0]).toBe("Track 0");
    await act(async () => usePlayerStore.setState({ loopMode: "none" }));
    expect(row()).toBeNull();
  });

  it("does not claim an order while shuffling", async () => {
    playing(0, "shuffle");
    await render();
    expect(row()?.getAttribute("aria-label")).toBe("列表里的歌");
  });

  it("plays the clicked cover within the same list", async () => {
    playing(0, "all");
    await render();
    await click(row()?.querySelectorAll("button")[2]);
    expect(useAudioStore.getState().currentSong?.id).toBe("s3");
    expect(useQueueStore.getState().queue).toHaveLength(8);
    expect(useQueueStore.getState().currentIndex).toBe(3);
  });

  it("moves the row with the wheel", async () => {
    playing(0, "all");
    await render();
    const wheel = new WheelEvent("wheel", { deltaY: 100, bubbles: true });
    Object.defineProperty(wheel, "timeStamp", { value: 1000 });
    await act(async () => host.firstElementChild!.dispatchEvent(wheel));
    expect(upcoming()[0]).toBe("Track 2");
  });

  it("offers the first library song when nothing has been played, and starts it", async () => {
    usePlaylistStore.setState({ songs });
    await render();
    expect(heading()).toBe("Track 0");
    await click(host.querySelector('[aria-label="播放"]:not([title])'));
    expect(useAudioStore.getState().currentSong?.id).toBe("s0");
  });

  it("keeps demo tracks without audio out of playback", async () => {
    usePlaylistStore.setState({ songs: [{ ...songs[0], id: "demo-1", audioUrl: "" }] });
    await render();
    await click(host.querySelector('[aria-label="播放"]:not([title])'));
    expect(useAudioStore.getState().currentSong).toBeNull();
    expect(useToastStore.getState().toasts.at(-1)?.type).toBe("warning");
  });

  it("opens the player page from the cover and from 看歌词", async () => {
    playing(0, "all");
    await render();
    await click([...host.querySelectorAll("button")].find((b) => b.textContent === "看歌词"));
    expect(useUiShellStore.getState().currentView).toBe("player");
    useUiShellStore.setState({ currentView: "home" });
    await click(host.querySelector('[aria-label="打开播放页"]'));
    expect(useUiShellStore.getState().currentView).toBe("player");
  });

  it("says the library is empty only after saved data has loaded", async () => {
    setHydrationStatus("hydrating");
    await render();
    expect(heading()).toBeUndefined();
    await act(async () => setHydrationStatus("ready"));
    expect(heading()).toBe("曲库是空的");
    expect(host.querySelector('a[href="/data-manager"]')?.textContent).toBe("导入音乐");
  });
});
