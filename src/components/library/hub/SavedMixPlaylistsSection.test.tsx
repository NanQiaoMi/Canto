import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Song } from "@/types/song";
import { usePlaylistGroupStore, type PlaylistGroup } from "@/store/playlistGroupStore";
import { useToastStore } from "@/store/toastStore";
import { SavedMixPlaylistsSection } from "./SavedMixPlaylistsSection";

const mocks = vi.hoisted(() => ({
  playQueue: vi.fn(),
}));

vi.mock("@/store/audioStore", () => ({
  useAudioStore: (selector: (s: { playQueue: typeof mocks.playQueue }) => unknown) =>
    selector({ playQueue: mocks.playQueue }),
}));

const songs: Song[] = ["Midnight City", "Reunion", "Wait", "Outro"].map((title) => ({
  id: title,
  title,
  artist: "M83",
  album: "Hurry Up",
  duration: 245,
  source: "local",
}));

const mix = (id: string, name: string, list: Song[]): PlaylistGroup => ({
  id,
  type: "custom",
  name,
  cover: "cover.jpg",
  songs: list,
  createdAt: 1,
  updatedAt: 1,
});

describe("SavedMixPlaylistsSection", () => {
  let container: HTMLDivElement;
  let root: Root;

  const show = async (groups: PlaylistGroup[]) => {
    usePlaylistGroupStore.setState({ groups, currentGroupId: null });
    await act(async () => root.render(<SavedMixPlaylistsSection />));
  };
  const button = (text: string) =>
    [...container.querySelectorAll("button")].find((item) => item.textContent?.trim() === text);
  const click = (text: string) => act(async () => button(text)?.click());

  beforeEach(() => {
    mocks.playQueue.mockClear();
    useToastStore.setState({ toasts: [] });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("没有混音歌单时什么都不画", async () => {
    await show([{ ...mix("recent", "Recently Played", songs), type: "recent" }]);
    expect(container.innerHTML).toBe("");
  });

  it("写出歌数和前三首，点歌单名或「播放」都从头放", async () => {
    await show([mix("mix-1", "Road mix", songs)]);
    expect(container.querySelector("h2")?.textContent).toBe("混音歌单");
    expect(container.textContent).toContain("4 首");
    expect(container.textContent).toContain("Midnight City、Reunion、Wait");
    expect(container.textContent).not.toContain("Outro");

    await click("Road mix");
    await click("播放");
    expect(mocks.playQueue.mock.calls).toEqual([
      [songs, 0],
      [songs, 0],
    ]);
  });

  it("删除后整块消失，撤销就回来", async () => {
    await show([mix("mix-1", "Road mix", songs)]);
    await click("删除");
    expect(container.innerHTML).toBe("");

    const toast = useToastStore.getState().toasts.at(-1);
    expect(toast?.message).toBe("已删除混音歌单「Road mix」");
    await act(async () => toast?.action?.run());
    expect(container.textContent).toContain("Road mix");
  });

  it("空歌单直说，只能删除", async () => {
    await show([mix("mix-1", "Empty mix", [])]);
    expect(container.textContent).toContain("还没有歌");
    expect([...container.querySelectorAll("button")].map((item) => item.textContent)).toEqual([
      "删除",
    ]);
  });
});
