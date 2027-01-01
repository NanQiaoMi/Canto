import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useAudioStore } from "@/store/audioStore";
import { usePanelStore } from "@/store/panelStore";
import { usePlayerStore } from "@/store/playerStore";
import type { Song } from "@/types/song";
import { FullscreenLyrics } from "./FullscreenLyrics";

const heard = vi.hoisted(() => ({ results: new Map<string, unknown>(), next: null as unknown }));
vi.mock("@/services/discEngraver", async (original) => ({
  ...(await original<object>()),
  listenForDisc: vi.fn(async (id: string) => {
    heard.results.set(id, heard.next);
    return true;
  }),
  peekGroove: (id: string) => heard.results.get(id),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/",
}));

const song = { id: "a", title: "甲", artist: "乙", duration: 100, source: "local" } as Song;
const groove = { levels: new Uint8Array(100).fill(200), duration: 100 };
const onClose = vi.fn();
const seekTo = vi.fn();
let host: HTMLDivElement;
let root: Root;
const render = (shown: Song = song) => {
  usePlayerStore.setState({ currentSong: shown });
  return act(async () => root.render(<FullscreenLyrics onClose={onClose} />));
};
const canvas = () => host.querySelector<HTMLElement>('[data-testid="groove-rings"]')!;
const rings = () => [...host.querySelectorAll<HTMLElement>('[aria-label^="从"]')];
const button = (name: string) =>
  [...host.querySelectorAll("button")].find((item) => item.textContent === name);
const clickAt = (x: number, y: number) =>
  act(async () =>
    canvas().dispatchEvent(
      new MouseEvent("click", { bubbles: true, detail: 1, clientX: x, clientY: y })
    )
  );

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    }
  );
  // 圆心在 (1000, 300)，里面 400 留给唱片
  const sizes = { clientWidth: 1000, clientHeight: 600, offsetWidth: 400 } as const;
  for (const [key, value] of Object.entries(sizes))
    vi.spyOn(HTMLElement.prototype, key as keyof typeof sizes, "get").mockReturnValue(value);
  vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockReturnValue(300);
  heard.results.clear();
  heard.next = groove;
  onClose.mockClear();
  seekTo.mockClear();
  useAudioStore.setState({ seekTo });
  usePlayerStore.setState(usePlayerStore.getInitialState(), true);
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

it("听完响度就一圈一圈排开，找歌词的两个入口在左上角，放到哪圈哪圈放大", async () => {
  await render();
  expect(host.textContent).toContain("正在听这首歌的响度");
  expect(button("歌词设置")).toBeUndefined();
  await act(async () => vi.advanceTimersByTimeAsync(1300));
  expect(rings().length).toBeGreaterThan(2);
  expect(rings()[0].dataset.now).toBe("true");
  await act(async () => usePlayerStore.setState({ currentTime: 99 }));
  expect(rings()[0].dataset.now).toBeUndefined();
  expect(rings().at(-1)!.dataset.now).toBe("true");
  await act(async () => button("搜索歌词")!.click());
  expect(usePanelStore.getState().panels.lyricsSearch).toBe(true);
  await act(async () => button("手动导入")!.click());
  expect(usePanelStore.getState().panels.lyricsImport).toBe(true);
  expect(onClose).not.toHaveBeenCalled();
});

it("点线跳过去，点线以外退出；读屏软件点一圈从那圈开头放", async () => {
  heard.results.set("a", groove);
  await render();
  await clickAt(30, 300);
  expect(seekTo).toHaveBeenCalledTimes(1);
  expect(seekTo.mock.calls[0][0]).toBeGreaterThan(0);
  expect(onClose).not.toHaveBeenCalled();
  await act(async () => rings()[0].click());
  expect(seekTo).toHaveBeenLastCalledWith(0);
  await clickAt(5, 5);
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(seekTo).toHaveBeenCalledTimes(2);
});

it("触屏上控件隐藏时，第一下只叫出控件", async () => {
  heard.results.set("a", groove);
  usePlayerStore.setState({ isPlaying: true });
  await render();
  await act(async () => vi.advanceTimersByTimeAsync(3100));
  expect(host.querySelector("[data-idle]")).not.toBeNull();
  const press = () =>
    act(async () => {
      const event = new MouseEvent("pointerdown", { bubbles: true });
      Object.defineProperty(event, "pointerType", { value: "touch" });
      canvas().dispatchEvent(event);
    });
  await press();
  await clickAt(30, 300);
  expect(seekTo).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
  await press();
  await clickAt(30, 300);
  expect(seekTo).toHaveBeenCalledTimes(1);
});

it("本机没有音频或读不出来的歌，保持一句话，不画假的", async () => {
  heard.next = "missing";
  await render({ ...song, id: "online", source: "netease" });
  expect(canvas()).toBeNull();
  heard.next = "unreadable";
  await render({ ...song, id: "broken" });
  await act(async () => vi.advanceTimersByTimeAsync(1300));
  expect(canvas()).toBeNull();
  expect(host.textContent).toContain("这首歌还没有歌词");
  expect(button("歌词设置")).toBeDefined();
});

it("有歌词的歌不去听响度", async () => {
  await render({ ...song, lyrics: "[00:01.00]一" });
  await act(async () => vi.advanceTimersByTimeAsync(1300));
  expect(heard.results.size).toBe(0);
});
