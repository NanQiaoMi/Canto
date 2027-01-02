import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Song } from "@/types/song";

vi.mock("@/store/useOfflineDownloadStore", () => {
  const state = { offlineRecords: [], loadOfflineRecords: async () => undefined };
  return { useOfflineDownloadStore: (pick: (value: typeof state) => unknown) => pick(state) };
});
vi.mock("@/components/paper/EngravedDisc", () => ({ EngravedDisc: () => <i data-disc="" /> }));
vi.mock("@/utils/colorExtractor", async (original) => ({
  ...(await original<typeof import("@/utils/colorExtractor")>()),
  extractCoverInk: async () => null,
}));

import { readPlaylists } from "@/store/actions/songMenuActions";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { ArtistPoster } from "./ArtistPoster";

const song = (id: string, title: string, artist: string, more: Partial<Song> = {}): Song => ({
  id,
  title,
  artist,
  duration: 200,
  source: "local",
  ...more,
});
const library = [
  song("1", "晴天", "周杰伦", { album: "叶惠美", cover: "/a.jpg" }),
  song("2", "七里香", "周杰伦", { album: "七里香", cover: "/b.jpg" }),
  song("3", "千里之外", "周杰伦;费玉清", { album: "依然范特西", cover: "/c.jpg" }),
  song("4", "以父之名", "周杰伦", { album: "叶惠美", cover: "/a2.jpg" }),
  song("5", "红豆", "王菲"),
];

let root: Root;
let host: HTMLDivElement;
const playQueue = vi.fn();
const onClose = vi.fn();
const onSearch = vi.fn();
const $$ = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const word = (text: string) => $$("button").find((item) => item.textContent === text)!;
const titles = () => $$("[data-row-main]").map((item) => item.textContent);
const open = (artist: string | null, isOpen = true) =>
  act(async () =>
    root.render(
      <ArtistPoster artist={artist} isOpen={isOpen} onClose={onClose} onSearch={onSearch} />
    )
  );

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.setItem(
    "listening_history",
    JSON.stringify({
      "2": { songId: "2", song: library[1], playCount: 9 },
      "4": { songId: "4", song: library[3], playCount: 2 },
    })
  );
  usePlaylistStore.setState({ songs: library });
  usePlayerStore.setState({ currentSong: library[3] });
  useAudioStore.setState({ playQueue });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  localStorage.clear();
  usePlayerStore.setState({ currentSong: null });
});

describe("歌手海报", () => {
  it("只列这位歌手的歌，放得多的在前；同一张专辑只有一张封面，放得多的更大", async () => {
    await open("周杰伦");
    expect(titles()).toEqual(["七里香", "以父之名", "千里之外", "晴天"]);
    expect(document.body.textContent).toContain("曲库里 4 首，记录里放过 11 次，最常放《七里香》");
    const tiles = $$("[data-tile]");
    expect(tiles.map((tile) => tile.dataset.tile).sort()).toEqual(["2", "3", "4"]);
    expect(tiles[0].getAttribute("aria-label")).toBe("播放《七里香》，这张封面的歌放过 9 次");
    const sizeOf = (id: string) =>
      Number(/span (\d+)/.exec(tiles.find((tile) => tile.dataset.tile === id)!.style.cssText)![1]);
    expect(sizeOf("2")).toBeGreaterThan(sizeOf("3"));
  });

  it("点封面或点一行都从那首放起，正在放的有标记", async () => {
    await open("周杰伦");
    const order = titles();
    act(() => $$('[data-tile="3"]')[0].click());
    expect(playQueue.mock.lastCall?.[1]).toBe(order.indexOf("千里之外"));
    act(() => $$("[data-row-main]")[3].click());
    expect(playQueue.mock.lastCall?.[1]).toBe(3);
    act(() => word("播放全部").click());
    expect(playQueue.mock.lastCall?.[1]).toBe(0);
    expect(playQueue.mock.lastCall?.[0]).toHaveLength(4);
    expect($$("[data-list-row][aria-current]")[0].textContent).toContain("以父之名");
    expect($$("[data-tile][aria-current]")[0].dataset.tile).toBe("4");
  });

  it("存成歌单，去网上找，按 Esc 关掉", async () => {
    await open("周杰伦");
    act(() => word("存成歌单").click());
    const saved = readPlaylists().at(-1)!;
    expect(saved.title).toBe("周杰伦");
    expect(saved.songs.map(({ title }) => title)).toEqual(titles());
    act(() => word("在网上找更多").click());
    expect(onSearch).toHaveBeenCalledWith("周杰伦");
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("没有播放记录就不提次数，都一样大；没有封面就刻一张唱片", async () => {
    localStorage.removeItem("listening_history");
    await open("周杰伦");
    expect(document.body.textContent).not.toContain("放过");
    expect(
      new Set($$("[data-tile]").map((tile) => /span \d+/.exec(tile.style.cssText)?.[0]))
    ).toHaveProperty("size", 1);
    await open("王菲");
    expect($$("[data-tile]")).toHaveLength(0);
    expect($$("[data-disc]")).toHaveLength(1);
  });

  it("曲库里没有这位歌手就直说，并能去网上找；没给名字不打开", async () => {
    await open(null);
    expect($$('[role="dialog"]')).toHaveLength(0);
    await open("李宗盛");
    expect($$('[data-state="empty"]')[0].textContent).toContain("曲库里还没有这位歌手的歌");
    expect(word("播放全部")).toBeUndefined();
    act(() => word("在网上找").click());
    expect(onSearch).toHaveBeenCalledWith("李宗盛");
  });

  it("面板换了宽度，名字按新的宽度重新放大缩小", async () => {
    const resized: (() => void)[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(onResize: () => void) {
          resized.push(onResize);
        }
        observe() {}
        disconnect() {}
      }
    );
    let width = 600;
    const sizeOf = (el: HTMLElement) => parseFloat(el.style.fontSize) || 0;
    // jsdom 不排版：一个字宽高都等于字号
    const spies = [
      vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => width),
      vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(function (
        this: HTMLElement
      ) {
        return sizeOf(this) * (this.textContent?.length ?? 0);
      }),
      vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (
        this: HTMLElement
      ) {
        return sizeOf(this);
      }),
    ];
    await open("周杰伦");
    const name = $$("h2").find((item) => item.textContent === "周杰伦")!;
    expect(sizeOf(name)).toBe(200);
    width = 330;
    act(() => resized.forEach((run) => run()));
    expect(sizeOf(name)).toBe(110);
    spies.forEach((spy) => spy.mockRestore());
    vi.unstubAllGlobals();
  });
});
