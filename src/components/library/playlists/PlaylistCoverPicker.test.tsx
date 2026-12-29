import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { artKindOf } from "@/lib/library/playlistArt";
import type { Playlist, Song } from "@/types/song";

const mocks = vi.hoisted(() => ({ extract: vi.fn() }));
vi.mock("@/utils/colorExtractor", () => ({ extractCoverInk: mocks.extract }));
vi.mock("@/components/shared/ui/CoverImage", () => ({
  CoverImage: ({ src }: { src: string }) => <i data-src={src} />,
}));

import { PlaylistCoverPicker } from "./PlaylistCoverPicker";

let run = 0;
let root: Root;
let host: HTMLDivElement;
const onPick = vi.fn();
const onClose = vi.fn();

// 读过的颜色整个应用记一份，每个用例换一批封面
const list = (count: number, more: Partial<Song> = {}): Song[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `s${i}`,
    title: `歌${i}`,
    artist: "人",
    duration: 200,
    source: "local",
    cover: `/c${run}-${i}.jpg`,
    ...more,
  }));
const show = (
  songs: Song[],
  cover?: string,
  sounds?: ReadonlyMap<string, ArrayLike<number>>
): Promise<void> =>
  act(async () => {
    const playlist: Playlist = { id: "p", title: "夜里开车", cover, songs };
    const covers = songs.flatMap((song) => song.cover ?? []).slice(0, 4);
    root.render(<PlaylistCoverPicker {...{ playlist, songs, covers, sounds, onPick, onClose }} />);
  });
const tile = (choice: string) => host.querySelector<HTMLElement>(`[data-choice="${choice}"]`)!;
const picture = (choice: string) =>
  tile(choice).querySelector<HTMLElement>("[data-src]")!.dataset.src!;
const pressed = () =>
  [...host.querySelectorAll<HTMLElement>('[aria-pressed="true"]')].map((el) => el.dataset.choice);
const status = () => host.querySelector('[role="status"]')!.textContent;
const escape = (target: EventTarget) =>
  act(() => {
    target.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
    );
  });

beforeEach(() => {
  run += 1;
  vi.clearAllMocks();
  mocks.extract.mockResolvedValue({ vivid: 1, hue: 200 });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

describe("PlaylistCoverPicker", () => {
  it("四种并排，点一下就换上；拼图是 null", async () => {
    await show(list(5));
    expect([...host.querySelectorAll("b")].map((el) => el.textContent)).toEqual([
      "拼图",
      "色带",
      "刻线",
      "大字",
    ]);
    expect(pressed()).toEqual(["collage"]);
    for (const kind of ["stripes", "lines", "type"]) {
      act(() => tile(kind).click());
      const cover = onPick.mock.lastCall![0];
      expect(artKindOf(cover)).toBe(kind);
      expect(cover).toBe(picture(kind));
    }
    await show(list(5), picture("lines"));
    expect(pressed()).toEqual(["lines"]);
    act(() => tile("collage").click());
    expect(onPick).toHaveBeenLastCalledWith(null);
  });

  it("颜色没到先按名字画，到了再变，不自己去换存好的封面", async () => {
    let finish: (ink: unknown) => void = () => undefined;
    mocks.extract.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
    const songs = list(1);
    await show(songs);
    const early = picture("stripes");
    act(() => tile("stripes").click());
    await show(songs, early);
    expect(status()).toBe("正在读封面的颜色");

    await act(async () => finish({ vivid: 1, hue: 140 }));
    expect(picture("stripes")).not.toBe(early);
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(status()).toContain("再点一下");
    act(() => tile("stripes").click());
    expect(onPick).toHaveBeenLastCalledWith(picture("stripes"));
  });

  it("一次只读三张，最多读画得到的六十张，关掉就不读了", async () => {
    const waiting: ((ink: unknown) => void)[] = [];
    mocks.extract.mockImplementation(() => new Promise((resolve) => waiting.push(resolve)));
    await show(list(300));
    expect(mocks.extract).toHaveBeenCalledTimes(3);
    for (let i = 0; i < 200; i++) await act(async () => waiting[i]?.(null));
    expect(mocks.extract.mock.calls.length).toBeLessThanOrEqual(61);
    expect(status()).toBe("");

    run += 1;
    mocks.extract.mockClear();
    await show(list(9));
    act(() => root.unmount());
    await act(async () => waiting.forEach((resolve) => resolve(null)));
    expect(mocks.extract).toHaveBeenCalledTimes(3);
    root = createRoot(host);
  });

  it("如实说有几首是按声音刻的", async () => {
    const sound = [0, 0.5, 1];
    await show(list(3));
    expect(tile("lines").textContent).toContain("都是按歌名刻的");
    await show(list(3), undefined, new Map([["s1", sound]]));
    expect(tile("lines").textContent).toContain("1 首按声音刻，其余 2 首按歌名刻");
    await show(list(100));
    expect(tile("lines").textContent).toContain("挑了 32 首，都是按歌名刻的");
  });

  it("没有歌、不知道歌长、没有封面时照实说", async () => {
    await show([]);
    expect(tile("stripes").textContent).toContain("还没有歌");
    expect(tile("collage").textContent).toContain("空唱片");
    await show([...list(2), { ...list(1)[0], id: "x", duration: 0 }]);
    expect(tile("stripes").textContent).toContain("1 首不知道多长");
  });

  it("歌单自己带的封面不算四种里的哪一种", async () => {
    await show(list(2), "https://img.example/a.jpg");
    expect(pressed()).toEqual([]);
    expect(status()).toBe("现在用的是歌单自己带的封面");
  });

  it("Esc 只关这一层，焦点在哪都行；上面还有别的就先不关", async () => {
    const below = vi.fn();
    window.addEventListener("keydown", below);
    await show(list(2));
    escape(tile("type"));
    escape(document.body);
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(below).not.toHaveBeenCalled();

    const menu = document.body.appendChild(document.createElement("div"));
    menu.dataset.libraryLayer = "";
    escape(document.body);
    expect(onClose).toHaveBeenCalledTimes(2);
    window.removeEventListener("keydown", below);
  });
});
