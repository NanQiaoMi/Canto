import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useLibraryHealthStore } from "@/store/libraryHealthStore";
import { usePlaylistStore } from "@/store/playlistStore";
import type { Song } from "@/types/song";
import { SongGaps } from "./SongGaps";

const mocks = vi.hoisted(() => ({
  changeLibrary: vi.fn((..._args: unknown[]) => true),
  removeFromLibrary: vi.fn(),
}));
vi.mock("@/store/actions/libraryActions", () => mocks);

const song = (id: string, change: Partial<Song> = {}): Song => ({
  id,
  title: id,
  artist: "甲",
  duration: 200,
  source: "local",
  audioUrl: `stored://${id}`,
  cover: "data:image/png;base64,a",
  lyrics: "[00:01.00]词",
  ...change,
});
let container: HTMLDivElement;
let root: Root;
const click = (name: string) =>
  act(() =>
    [...container.querySelectorAll<HTMLElement>("button")]
      .find((b) => b.textContent === name || b.getAttribute("aria-label") === name)!
      .click()
  );

beforeEach(async () => {
  vi.clearAllMocks();
  useLibraryHealthStore.setState({ autoScan: true, ignoredIssueIds: [] });
  usePlaylistStore.setState({
    songs: [
      song("没封面一", { cover: "" }),
      song("没封面二", { cover: "" }),
      song("丢了一", { audioUrl: "" }),
      song("丢了二", { audioUrl: "" }),
      song("齐的"),
    ],
  });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await act(async () => root.render(<SongGaps />));
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("缺东西的歌", () => {
  it("写明几首，点开看是哪些，一次开一组", () => {
    expect(container.textContent).toContain("4 首歌缺点东西");
    expect(container.textContent).toContain("没有封面，2 首");
    expect(container.textContent).not.toContain("没封面一");
    click("看看哪些没有封面");
    expect(container.textContent).toContain("没封面一");
    click("看看哪些找不到文件");
    expect(container.textContent).not.toContain("没封面一");
  });

  it("不用管的记下来，还能重新列出", () => {
    click("看看哪些没有封面");
    click("《没封面一》不用管");
    expect(useLibraryHealthStore.getState().ignoredIssueIds).toEqual(["missing_cover-没封面一"]);
    expect(container.textContent).toContain("没有封面，1 首");
    click("重新列出不用管的 1 条");
    expect(container.textContent).toContain("没有封面，2 首");
  });

  it("找不到文件的先问再一起拿掉", () => {
    click("看看哪些找不到文件");
    click("都拿掉");
    expect(mocks.changeLibrary).not.toHaveBeenCalled();
    click("拿掉 2 首");
    expect([...(mocks.changeLibrary.mock.calls[0][0] as Map<string, null>).keys()]).toHaveLength(2);
  });

  it("自动看一遍的开关是真的那一个", () => {
    act(() => container.querySelector<HTMLElement>('[role="switch"]')!.click());
    expect(useLibraryHealthStore.getState().autoScan).toBe(false);
  });
});
