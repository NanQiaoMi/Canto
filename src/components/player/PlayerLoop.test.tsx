import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useABLoopStore } from "@/store/abLoopStore";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import { useUiShellStore } from "@/store/uiShellStore";
import type { Song } from "@/types/song";
import { PlayerStage } from "./PlayerStage";

const heard = vi.hoisted(() => ({ results: new Map<string, unknown>() }));
vi.mock("@/services/discEngraver", async (original) => ({
  ...(await original<object>()),
  listenForDisc: vi.fn(async () => true),
  peekGroove: (id: string) => heard.results.get(id),
}));

const sung = {
  id: "sung",
  title: "有词",
  artist: "乙",
  duration: 100,
  source: "local",
  lyrics: "[00:10.00]一\n[00:20.00]二\n[00:30.00]三\n[00:40.00]四\n[00:50.00]五",
} as Song;
const bare = { ...sung, id: "bare", lyrics: "" } as Song;
const seekTo = vi.fn();
let host: HTMLDivElement;
let root: Root;
const play = (song: Song) =>
  act(async () => {
    usePlayerStore.setState({ currentSong: song, duration: 100, currentTime: 0 });
    root.render(<PlayerStage />);
  });
const button = (name: string) =>
  [...host.querySelectorAll("button")].find((item) => item.textContent === name);
const click = (element: Element | null | undefined) =>
  act(async () => element!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
const lines = () => host.querySelectorAll("[data-lyric-line]");
const loop = () => {
  const { isEnabled, pointA, pointB } = useABLoopStore.getState();
  return isEnabled ? [pointA, pointB] : null;
};
const pointer = (element: Element, type: string, clientX: number, clientY: number) =>
  act(async () => {
    const event = new MouseEvent(type, { bubbles: true, clientX, clientY, button: 0 });
    Object.defineProperties(event, { isPrimary: { value: true }, pointerId: { value: 1 } });
    element.dispatchEvent(event);
  });

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    }
  );
  // 一行 500 宽，时间栏 48；100 秒排满 600 高
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(548);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 548, 600)
  );
  heard.results.set("bare", { levels: new Uint8Array(100).fill(200), duration: 100 });
  seekTo.mockClear();
  useAudioStore.setState({ ...useAudioStore.getInitialState(), seekTo }, true);
  useABLoopStore.setState(useABLoopStore.getInitialState(), true);
  useUiShellStore.setState({ currentView: "player", fullscreenSurface: "none" });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  heard.results.clear();
  useAudioStore.setState(useAudioStore.getInitialState(), true);
  usePlayerStore.setState(usePlayerStore.getInitialState(), true);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("有歌词：点第一句和最后一句，从这句开头放到下一句开口", async () => {
  await play(sung);
  await click(button("循环一段"));
  expect(button("循环一段")).toBeUndefined();
  expect(host.textContent).toContain("点第一句");
  await click(lines()[1]);
  expect(seekTo).not.toHaveBeenCalled();
  expect(host.textContent).toContain("再点最后一句");
  await click(lines()[2]);
  expect(loop()).toEqual([20, 40]);
  expect(seekTo).toHaveBeenLastCalledWith(20);
  expect([...lines()].map((line) => line.hasAttribute("data-in"))).toEqual([
    false,
    true,
    true,
    false,
    false,
  ]);
  expect(host.textContent).toContain("第 1 遍");
  await act(async () => useABLoopStore.getState().incrementLoopCount());
  expect(host.textContent).toContain("第 2 遍");
  await click(button("不循环了"));
  expect(loop()).toBeNull();
  expect(button("循环一段")).toBeDefined();
});

it("先点后面再点前面也行；最后一句一直到歌放完", async () => {
  await play(sung);
  await click(button("循环一段"));
  await click(lines()[4]);
  await click(lines()[3]);
  expect(loop()![0]).toBe(40);
  expect(loop()![1]).toBeCloseTo(99.9);
});

it("选到一半：点空白不进全屏，Esc 停下，原来那一段还在", async () => {
  await play(sung);
  await act(async () => useABLoopStore.getState().startLoop("sung", 10, 20));
  await click(button("重选这一段"));
  await click(host.querySelector('[data-testid="player-lyrics-area"]'));
  expect(useUiShellStore.getState().fullscreenSurface).toBe("none");
  await act(async () => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  });
  expect(host.textContent).toContain("第 1 遍");
  expect(loop()).toEqual([10, 20]);
});

it("换歌以后，选到一半的和循环着的都不再显示", async () => {
  await play(sung);
  await click(button("循环一段"));
  await play(bare);
  expect(button("循环一段")).toBeDefined();
  expect(host.textContent).not.toContain("取消");
});

it("没有歌词：在线上拖一段就开始，两头能用方向键挪", async () => {
  await play(bare);
  await click(button("循环一段"));
  const catcher = host.querySelector('[data-testid="loop-catcher"]')!;
  await pointer(catcher, "pointerdown", 48, 0);
  await pointer(catcher, "pointermove", 298, 0);
  expect(host.querySelector('[data-testid="loop-block"]')).not.toBeNull();
  expect(loop()).toBeNull();
  await pointer(catcher, "pointerup", 298, 0);
  const [a, b] = loop()!;
  expect(a).toBe(0);
  expect(b).toBeGreaterThan(1);
  const ends = host.querySelectorAll<HTMLElement>('[role="slider"]');
  expect(ends).toHaveLength(2);
  await act(async () =>
    ends[1].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }))
  );
  expect(loop()).toEqual([0, b! + 1]);
});

it("没有歌词：只点一下是定开头，再点一下定结尾", async () => {
  await play(bare);
  await click(button("循环一段"));
  const catcher = host.querySelector('[data-testid="loop-catcher"]')!;
  const tap = async (x: number, y: number) => {
    await pointer(catcher, "pointerdown", x, y);
    await pointer(catcher, "pointerup", x, y);
  };
  await tap(48, 0);
  expect(host.textContent).toContain("再点结尾");
  await tap(548, 599);
  expect(loop()![0]).toBe(0);
  expect(loop()![1]).toBeCloseTo(99.9);
});

it("没有歌词也没有音频：听着定开头和结尾", async () => {
  heard.results.set("bare", "missing");
  await play(bare);
  await click(button("循环一段"));
  await act(async () => usePlayerStore.setState({ currentTime: 12 }));
  await click(button("从正在放的地方开始"));
  expect((button("到正在放的地方") as HTMLButtonElement).disabled).toBe(true);
  await act(async () => usePlayerStore.setState({ currentTime: 25 }));
  await click(button("到正在放的地方"));
  expect(loop()).toEqual([12, 25]);
});
