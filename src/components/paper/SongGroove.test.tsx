import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { GrooveResult } from "@/services/discEngraver";
import { useAudioStore } from "@/store/audioStore";
import { usePanelStore } from "@/store/panelStore";
import { usePlayerStore } from "@/store/playerStore";
import type { Song } from "@/types/song";
import { SongGroove } from "./SongGroove";

const heard = vi.hoisted(() => ({ results: new Map<string, unknown>(), next: null as unknown }));
vi.mock("@/services/discEngraver", () => ({
  listenForDisc: vi.fn(async (id: string) => {
    heard.results.set(id, heard.next);
    return true;
  }),
  peekGroove: (id: string) => heard.results.get(id),
}));

const song = { id: "a", title: "甲", artist: "乙", duration: 100, source: "local" } as Song;
const groove: GrooveResult = { levels: new Uint8Array(100).fill(200), duration: 100 };
let host: HTMLDivElement;
let root: Root;
const seekTo = vi.fn();
const render = (shown: Song = song) => act(async () => root.render(<SongGroove song={shown} />));
const rows = () => [...host.querySelectorAll<HTMLElement>('[aria-label^="从"]')];

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    }
  );
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(548);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(100, 0, 500, 50)
  );
  heard.results.clear();
  heard.next = groove;
  seekTo.mockClear();
  useAudioStore.setState({ seekTo });
  usePlayerStore.setState({ ...usePlayerStore.getInitialState(), currentSong: song }, true);
  usePanelStore.getState().closeAllPanels();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  useAudioStore.setState(useAudioStore.getInitialState(), true);
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("听完响度就把整首歌一行一行排开，正在放的那行放大", async () => {
  await render();
  expect(rows()).toHaveLength(0);
  expect(host.textContent).toContain("正在听这首歌的响度");
  await act(async () => vi.advanceTimersByTimeAsync(1300));
  expect(rows().length).toBeGreaterThan(2);
  expect(rows()[0].dataset.now).toBe("true");
  await act(async () => usePlayerStore.setState({ currentTime: 99 }));
  expect(rows()[0].dataset.now).toBeUndefined();
  expect(rows().at(-1)!.dataset.now).toBe("true");
});

it("点哪里就从哪里放；没有位置的点击从那一行开头放", async () => {
  heard.results.set("a", groove);
  await render();
  const seconds = Number(
    rows()[1]
      .getAttribute("aria-label")!
      .match(/0:(\d+)/)![1]
  );
  const click = (init: MouseEventInit) =>
    act(async () => rows()[1].dispatchEvent(new MouseEvent("click", { bubbles: true, ...init })));
  await click({ detail: 1, clientX: 350 });
  expect(seekTo).toHaveBeenLastCalledWith(seconds * 1.5);
  await click({ detail: 0 });
  expect(seekTo).toHaveBeenLastCalledWith(seconds);
});

it("画面上的歌已经不在放时，不去跳转别的歌", async () => {
  heard.results.set("a", groove);
  usePlayerStore.setState({ currentSong: { ...song, id: "b" } });
  await render();
  await act(async () => rows()[1].click());
  expect(seekTo).not.toHaveBeenCalled();
});

it("画不出来时照实说原因，找歌词的两个入口都在", async () => {
  heard.next = "missing";
  await render({ ...song, id: "online", source: "netease" });
  await act(async () => vi.advanceTimersByTimeAsync(1300));
  expect(host.textContent).toContain("没有存在本机");
  heard.next = "unreadable";
  await render({ ...song, id: "broken" });
  await act(async () => vi.advanceTimersByTimeAsync(1300));
  expect(host.textContent).toContain("读不出来");
  expect(rows()).toHaveLength(0);
  const button = (name: string) =>
    [...host.querySelectorAll("button")].find((item) => item.textContent === name)!;
  await act(async () => button("搜索歌词").click());
  expect(usePanelStore.getState().panels.lyricsSearch).toBe(true);
  await act(async () => button("手动导入").click());
  expect(usePanelStore.getState().panels.lyricsImport).toBe(true);
});
