import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { usePlaylistStore } from "@/store/playlistStore";
import { useQueueStore, type HistorySong } from "@/store/queueStore";
import { useSearchStore } from "@/store/searchStore";
import { SearchStart } from "./SearchStart";

const played = (id: string, title: string): HistorySong => ({
  id,
  title,
  artist: "某人",
  duration: 200,
  playedAt: 1,
});
const on = { search: vi.fn(), play: vi.fn(), close: vi.fn() };
let host: HTMLDivElement;
let root: Root;

const show = async (terms: string[], history: HistorySong[]) => {
  useSearchStore.setState({ recentSearches: terms });
  useQueueStore.setState({ history });
  await act(async () =>
    root.render(<SearchStart onSearch={on.search} onPlay={on.play} onClose={on.close} />)
  );
};
const button = (label: string) =>
  [...host.querySelectorAll("button")].find(
    (item) => item.textContent === label || item.getAttribute("aria-label")?.startsWith(label)
  );

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.removeItem("listening_history");
  usePlaylistStore.setState({
    songs: [
      {
        id: "a",
        title: "在曲库",
        artist: "某人",
        duration: 200,
        source: "local",
        audioUrl: "blob:a",
      },
    ],
  });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

it("没有记录时只写怎么搜，不摆空的分组", async () => {
  await show([], []);
  expect(host.textContent).toContain("写个歌名或歌手就行");
  expect(host.textContent).not.toContain("最近");
  expect(host.querySelectorAll("button")).toHaveLength(0);
});

it("最近放的：曲库里的点了就放，网上的点了再搜一次，最多六张", async () => {
  await show(
    [],
    [played("a", "在曲库"), ...["b", "c", "d", "e", "f", "g"].map((id) => played(id, id))]
  );
  expect(host.querySelectorAll("[data-list-row]")).toHaveLength(6);
  await act(async () => button("播放《在曲库》")!.click());
  expect(on.play).toHaveBeenCalledWith(expect.objectContaining({ id: "a", audioUrl: "blob:a" }));
  await act(async () => button("搜《b》")!.click());
  expect(on.search).toHaveBeenCalledWith("b");
});

it("很久没放的：只用真实记录，点了就放；刚放过就不列", async () => {
  const record = { playCount: 3, lastPlayedAt: Date.now() - 90 * 24 * 60 * 60_000 };
  localStorage.setItem("listening_history", JSON.stringify({ a: record }));
  await show([], []);
  expect(host.textContent).toContain("很久没放的");
  expect(host.textContent).toContain("3 个月没放");
  await act(async () => button("播放《在曲库》")!.click());
  expect(on.play).toHaveBeenCalledWith(expect.objectContaining({ id: "a" }));
  await show([], [played("a", "在曲库")]);
  expect(host.textContent).not.toContain("很久没放的");
});

it("最近搜过：点词再搜，能移除一个或全清", async () => {
  await show(["晴天", "稻香"], []);
  await act(async () => button("晴天")!.click());
  expect(on.search).toHaveBeenCalledWith("晴天");
  await act(async () => button("移除搜索记录 晴天")!.click());
  expect(useSearchStore.getState().recentSearches).toEqual(["稻香"]);
  await act(async () => button("清空记录")!.click());
  expect(useSearchStore.getState().recentSearches).toEqual([]);
});
