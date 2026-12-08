import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Song } from "@/types/song";
import { usePlaylistGroupStore } from "@/store/playlistGroupStore";
import { SavedMixPlaylistsSection } from "./SavedMixPlaylistsSection";

const mocks = vi.hoisted(() => ({
  playQueue: vi.fn(),
}));

vi.mock("@/store/audioStore", () => ({
  useAudioStore: (selector: (s: { playQueue: typeof mocks.playQueue }) => unknown) =>
    selector({ playQueue: mocks.playQueue }),
}));

const songs: Song[] = [
  {
    id: "seed",
    title: "Midnight City",
    artist: "M83",
    album: "Hurry Up",
    duration: 245,
    source: "local",
  },
];

describe("SavedMixPlaylistsSection", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    mocks.playQueue.mockClear();
    usePlaylistGroupStore.setState({
      groups: [
        {
          id: "mix-1",
          type: "custom",
          name: "Road mix",
          cover: "cover.jpg",
          songs,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
      ],
      currentGroupId: "mix-1",
    });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("shows saved custom mix playlists and can play or delete them", async () => {
    await act(async () => {
      root.render(<SavedMixPlaylistsSection />);
    });

    expect(container.textContent).toContain("已保存的混音歌单");
    expect(container.textContent).toContain("Road mix");
    expect(container.textContent).toContain("Midnight City");

    const playBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "播放"
    );
    await act(async () => {
      playBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(mocks.playQueue).toHaveBeenCalledWith(songs, 0);

    const deleteBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "删除"
    );
    await act(async () => {
      deleteBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(usePlaylistGroupStore.getState().groups).toHaveLength(0);
    expect(container.textContent).toContain("暂无已保存的智能混音歌单");
  });
});
