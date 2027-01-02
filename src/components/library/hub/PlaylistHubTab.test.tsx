import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readSavedPlaylists, writeSavedPlaylists } from "@/lib/library/savedPlaylists";
import { usePlaylistStore } from "@/store/playlistStore";
import { useToastStore } from "@/store/toastStore";
import { useOfflineDownloadStore } from "@/store/useOfflineDownloadStore";
import type { Song } from "@/types/song";
import { PlaylistHubTab } from "./PlaylistHubTab";

const mocks = vi.hoisted(() => ({ playQueue: vi.fn(), isPhone: false }));
vi.mock("@/store/audioStore", () => ({
  useAudioStore: (selector: (s: { playQueue: typeof mocks.playQueue }) => unknown) =>
    selector({ playQueue: mocks.playQueue }),
}));
vi.mock("@/hooks/useMediaQuery", () => ({ useMediaQuery: () => mocks.isPhone }));
vi.mock("./PlaylistImportSheet", () => ({ PlaylistImportSheet: () => null }));

const song = (id: string): Song => ({
  id,
  title: `歌${id}`,
  artist: "某人",
  album: "某张",
  duration: 200,
  source: "local",
});

describe("歌单页", () => {
  let host: HTMLDivElement;
  let root: Root;
  const addBatchDownloads = vi.fn();

  const button = (text: string) =>
    [...host.querySelectorAll("button")].find((item) => item.textContent?.trim() === text)!;
  const click = (target: Element) => act(async () => (target as HTMLElement).click());
  const spine = (id: string) => host.querySelector(`[data-playlist-id="${id}"]`)!;
  const titles = () =>
    [...host.querySelectorAll("[data-library-song-id]")].map((row) =>
      row.getAttribute("data-library-song-id")
    );
  const type = (input: HTMLInputElement, value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  const render = () => act(async () => root.render(<PlaylistHubTab />));

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isPhone = false;
    localStorage.clear();
    usePlaylistStore.setState({ songs: [song("lib")] });
    useOfflineDownloadStore.setState({
      offlineRecords: [],
      loadOfflineRecords: vi.fn(),
      addBatchDownloads,
    });
    useToastStore.setState({ toasts: [] });
    writeSavedPlaylists([
      { id: "a", title: "夜路", songs: [song("1"), song("2"), song("3")] },
      { id: "b", title: "空的", songs: [] },
    ]);
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
  });

  it("「全部歌曲」排第一，跟着曲库走；点一张就看那一张", async () => {
    await render();
    expect(titles()).toEqual(["lib"]);
    expect(host.querySelector("h2")?.textContent).toBe("全部歌曲");
    // 现取的不能删
    expect(button("删除歌单")).toBeUndefined();

    await click(spine("a"));
    expect(titles()).toEqual(["1", "2", "3"]);
    expect(spine("a").getAttribute("aria-current")).toBe("true");

    await click(spine("b"));
    expect(host.textContent).toContain("这张歌单还没有歌");
    expect(button("播放全部")).toBeUndefined();
  });

  it("从点的那首开始放这张歌单", async () => {
    await render();
    await click(spine("a"));
    await click(host.querySelector('[data-library-song-id="2"] [data-row-main]')!);
    expect(mocks.playQueue.mock.calls[0][0].map((item: Song) => item.id)).toEqual(["1", "2", "3"]);
    expect(mocks.playQueue.mock.calls[0][1]).toBe(1);
  });

  it("新建后存下来并打开它", async () => {
    await render();
    await click(button("新建歌单"));
    await type(host.querySelector('[aria-label="新歌单的名字"]')!, "清晨");
    await click(button("建好"));
    expect(readSavedPlaylists().at(-1)).toMatchObject({ title: "清晨", songs: [] });
    expect(host.querySelector("h2")?.textContent).toBe("清晨");
  });

  it("移出一首和删除整张都能撤销", async () => {
    await render();
    await click(spine("a"));
    const undo = () => act(async () => useToastStore.getState().toasts.at(-1)!.action!.run());

    await click(host.querySelector('[title="移出歌单"]')!);
    expect(readSavedPlaylists().find(({ id }) => id === "a")!.songs).toHaveLength(2);
    await undo();
    expect(titles()).toEqual(["1", "2", "3"]);

    await click(button("删除歌单"));
    expect(spine("a")).toBeNull();
    await undo();
    expect(host.querySelector("h2")?.textContent).toBe("夜路");
    expect(readSavedPlaylists().map(({ id }) => id)).toEqual(["default-favorites", "a", "b"]);
  });

  it("挑几首下载：点歌名是选上不是播放，已经下载的跳过", async () => {
    useOfflineDownloadStore.setState({ offlineRecords: [{ songId: "1", title: "歌1" } as never] });
    await render();
    await click(spine("a"));
    await click(button("选几首"));
    for (const id of ["1", "3"]) {
      await click(host.querySelector(`[data-library-song-id="${id}"] [data-row-main]`)!);
    }
    expect(mocks.playQueue).not.toHaveBeenCalled();
    expect(host.textContent).toContain("选了 2 首");
    await click(button("下载选中的"));
    expect(addBatchDownloads.mock.calls[0][0].map((item: Song) => item.id)).toEqual(["3"]);
  });

  it("手机上点进去再返回，Esc 也是先返回", async () => {
    mocks.isPhone = true;
    await render();
    const page = () => host.firstElementChild!;
    expect(page().hasAttribute("data-open")).toBe(false);
    await click(spine("a"));
    expect(page().hasAttribute("data-open")).toBe(true);
    expect(document.activeElement).toBe(button("返回歌单"));
    await act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(page().hasAttribute("data-open")).toBe(false);
    expect(document.activeElement).toBe(spine("a"));
  });
});
