import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Song } from "@/types/song";

const mocks = vi.hoisted(() => ({ play: vi.fn(), playSong: vi.fn() }));
vi.mock("@/lib/audio/useIntegratedAudioPipeline", () => ({
  useIntegratedAudioPipeline: () => ({ playTrackWithPipeline: mocks.play }),
}));
vi.mock("@/services/metadataStorage", () => ({
  saveSongEmotions: vi.fn().mockResolvedValue(undefined),
  loadSongEmotions: vi.fn().mockResolvedValue({}),
}));

import { areaNames } from "@/lib/emotion/areaNames";
import { useAudioStore } from "@/store/audioStore";
import { useEmotionStore } from "@/store/emotionStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useQueueStore } from "@/store/queueStore";
import { useToastStore } from "@/store/toastStore";
import EmotionMatrixView from "./EmotionMatrixView";

const song = (id: string): Song => ({
  id,
  title: `歌${id}`,
  artist: "人",
  duration: 200,
  source: "local",
});
const songs = ["a", "b", "c", "d"].map(song);
const PLACES = {
  a: { x: -0.9, y: -0.9 },
  b: { x: 0, y: 0 },
  c: { x: 0.9, y: 0.9 },
  d: { x: 0.8, y: 0.7 },
};

let root: Root;
let host: HTMLDivElement;
const onClose = vi.fn();
const word = (text: string) =>
  [...document.querySelectorAll("button")].find((item) => item.textContent === text)!;
const click = (element: HTMLElement) => act(async () => element.click());
const field = (label: string) =>
  document.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!;
const type = (input: HTMLInputElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
const escape = () =>
  act(async () => {
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
    );
  });
/** 画布 1000×1000，左右留白 56、上下 36：地图上的点换成鼠标的位置 */
const at = (x: number, y: number) => ({ clientX: 500 + x * 444, clientY: 500 - y * 464 });
const pointer = (name: string, place: { clientX: number; clientY: number }) =>
  document
    .querySelector("canvas")!
    .dispatchEvent(new MouseEvent(name, { bubbles: true, cancelable: true, button: 0, ...place }));
const draw = (places: [number, number][]) =>
  act(async () => {
    pointer("pointerdown", at(...places[0]));
    for (const place of places) pointer("pointermove", at(...place));
    pointer("pointerup", at(...places[places.length - 1]));
  });
const listed = () =>
  [...document.querySelectorAll("[data-list] [data-row-main]")].map((item) => item.textContent);
const saved = () => JSON.parse(localStorage.getItem("vibe_custom_playlists_v1") ?? "[]");

beforeEach(async () => {
  localStorage.clear();
  areaNames.set({});
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(1000);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1000);
  useEmotionStore.setState(useEmotionStore.getInitialState(), true);
  useEmotionStore.setState({ emotionMap: PLACES });
  usePlaylistStore.setState({ songs });
  useAudioStore.setState({ playSong: mocks.playSong });
  mocks.play.mockReset();
  onClose.mockReset();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root.render(<EmotionMatrixView isOpen onClose={onClose} />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

describe("情感矩阵挑歌", () => {
  it("点一片地方挑出里面的歌，从安静排到有劲，能改名", async () => {
    await click(word("狂欢2 首"));
    expect(listed()).toEqual(["歌d", "歌c"]);
    await click(word("改名"));
    await type(field("这片叫什么"), "蹦迪");
    await click(word("改好了"));
    expect(document.querySelector("section h3")?.textContent).toBe("蹦迪");
    expect(localStorage.getItem("vibe_mood_area_names")).toContain("蹦迪");
  });

  it("圈一片存成歌单，还能撤销", async () => {
    await click(word("圈一片"));
    await draw([
      [-0.2, -0.2],
      [1, -0.2],
      [1, 1],
      [-0.2, 1],
    ]);
    expect(listed()).toEqual(["歌b", "歌d", "歌c"]);
    await type(field("歌单名"), "周五晚上");
    await click(word("存成歌单"));
    const made = saved().at(-1);
    expect(made.title).toBe("周五晚上");
    expect(made.songs.map(({ id }: Song) => id)).toEqual(["b", "d", "c"]);
    act(() => useToastStore.getState().toasts.at(-1)?.action?.run());
    expect(saved().some(({ title }: { title: string }) => title === "周五晚上")).toBe(false);
  });

  it("画条线，照线的方向排队播放", async () => {
    await click(word("画条线"));
    await draw([
      [0.95, 0.95],
      [0, 0],
      [-0.95, -0.95],
    ]);
    expect(listed()).toEqual(["歌c", "歌d", "歌b", "歌a"]);
    await click(word("播放"));
    expect(useQueueStore.getState().queue.map(({ id }) => id)).toEqual(["c", "d", "b", "a"]);
    expect(mocks.play).toHaveBeenCalledWith(expect.objectContaining({ id: "c" }));
  });

  it("用键盘走到一首、放它、找相似", async () => {
    const canvas = document.querySelector("canvas")!;
    const press = (key: string) =>
      act(async () => {
        canvas.dispatchEvent(
          new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })
        );
      });
    await press("ArrowRight");
    await press("Enter");
    expect(mocks.playSong).toHaveBeenCalledWith(expect.objectContaining({ id: "d" }));
    await click(word("找相似"));
    expect(listed()).toEqual(["歌d", "歌c", "歌b", "歌a"]);
  });

  it("挪位置记成自己标的，重新估不动它，也能放回去", async () => {
    await act(async () => {
      document.querySelector("canvas")!.focus();
    });
    const canvas = document.querySelector("canvas")!;
    const press = (key: string) =>
      act(async () => {
        canvas.dispatchEvent(
          new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })
        );
      });
    await press("ArrowRight");
    await press("Enter");
    await click(word("挪位置"));
    await act(async () => {
      pointer("pointerdown", at(-0.5, 0.5));
      pointer("pointerup", at(-0.5, 0.5));
    });
    const moved = useEmotionStore.getState().emotionMap.d;
    expect(moved.source).toBe("manual");
    expect(moved.x).toBeCloseTo(-0.5);
    await click(word("重新估一遍"));
    expect(useEmotionStore.getState().emotionMap.d).toEqual(moved);
    await click(word("放回估的位置"));
    expect(useEmotionStore.getState().emotionMap.d).toBeUndefined();
  });

  it("圈空了直说；Esc 先放开挑的歌，再收画笔，最后才关", async () => {
    await click(word("圈一片"));
    await draw([
      [-0.9, 0.5],
      [-0.7, 0.5],
      [-0.7, 0.7],
    ]);
    expect(useToastStore.getState().toasts.at(-1)?.message).toContain("圈里没有歌");
    await click(word("狂欢2 首"));
    await escape();
    expect(listed()).toEqual([]);
    await escape();
    expect(word("看").getAttribute("aria-pressed")).toBe("true");
    expect(onClose).not.toHaveBeenCalled();
    await escape();
    expect(onClose).toHaveBeenCalled();
  });
});
