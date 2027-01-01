import "fake-indexeddb/auto";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { usePlaylistStore } from "@/store/playlistStore";
import { useToastStore } from "@/store/toastStore";
import type { Song } from "@/types/song";
import { SavedOnlineSongs } from "./SavedOnlineSongs";

const song = (id: string, source: string, audioUrl: string): Song => ({
  id,
  title: id,
  artist: "甲",
  duration: 1,
  source,
  audioUrl,
});

it("只列网上的歌；全部存下后说清几首成了几首没成；清空先问", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async (url: string) =>
        new Response(new ArrayBuffer(10), { status: /bad/.test(url) ? 404 : 200 })
    )
  );
  usePlaylistStore.setState({
    songs: [
      song("导入的", "local", "stored://a"),
      song("网一", "qq", "https://x.test/1"),
      song("网二", "qq", "https://x.test/bad"),
      song("没地址", "qq", ""),
    ],
  });
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  const button = (text: string) =>
    [...container.querySelectorAll("button")].find((b) => b.textContent === text);
  await act(async () => root.render(<SavedOnlineSongs />));
  expect(container.textContent).not.toContain("导入的，");
  expect(container.querySelectorAll("li")).toHaveLength(2);
  expect(container.textContent).toContain("有 1 首放的时候才取得到地址");

  await act(async () => button("把其余 2 首都存下")!.click());
  await vi.waitFor(() =>
    expect(useToastStore.getState().toasts.at(-1)?.message).toContain("存下了 1 首，1 首没存成")
  );
  await act(async () => undefined);
  expect(button("从电脑上删掉")).toBeDefined();
  // 收进曲库的歌刷新后没有地址，存过的照样列着、删得掉
  await act(async () =>
    usePlaylistStore.setState(({ songs }) => ({
      songs: songs.map((item) => (item.id === "网一" ? { ...item, audioUrl: undefined } : item)),
    }))
  );
  expect(button("从电脑上删掉")).toBeDefined();
  await act(async () => button("清空存下的")!.click());
  expect(button("从电脑上删掉")).toBeDefined();
  await act(async () => button("删掉 1 首")!.click());
  await vi.waitFor(() => expect(button("从电脑上删掉")).toBeUndefined());
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});
