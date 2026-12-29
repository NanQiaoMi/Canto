import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePlaylistStore } from "@/store/playlistStore";
import { useStorageAnalyticsStore } from "@/store/useStorageAnalyticsStore";
import type { Song } from "@/types/song";
import { DuplicateSongs } from "./DuplicateSongs";

const changeLibrary = vi.hoisted(() => vi.fn((..._args: unknown[]) => false));
vi.mock("@/store/actions/libraryActions", () => ({ changeLibrary }));

const song = (id: string, title: string): Song => ({
  id,
  title,
  artist: "甲",
  duration: 200,
  source: "local",
  format: "mp3",
});

let container: HTMLDivElement;
let root: Root;
const button = (text: string) =>
  [...container.querySelectorAll("button")].find((b) => b.textContent === text)!;
/** 要拿掉哪份、换成哪份 */
const asked = () =>
  [...(changeLibrary.mock.calls[0][0] as Map<string, Song>)].map(([from, to]) => [from, to.id]);

beforeEach(async () => {
  changeLibrary.mockClear();
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  const songs = [song("a1", "甲歌"), song("a2", "甲歌"), song("b1", "乙歌"), song("b2", "乙歌")];
  usePlaylistStore.setState({ songs });
  useStorageAnalyticsStore.setState((state) => ({
    lastUpdated: 1,
    storageDetails: {
      ...state.storageDetails,
      fileBytes: new Map([
        ["a1", 3_000_000],
        ["a2", 8_000_000],
        ["b1", 8_000_000],
        ["b2", 3_000_000],
      ]),
    },
  }));
  await act(async () => root.render(<DuplicateSongs />));
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("重复的歌", () => {
  it("先列出来问过再拿掉，默认留码率高的那份", () => {
    act(() => button("拿掉多出来的 2 份").click());
    expect(changeLibrary).not.toHaveBeenCalled();
    act(() => button("拿掉 2 份").click());
    expect(asked()).toEqual([
      ["local:a1", "a2"],
      ["local:b2", "b1"],
    ]);
  });

  it("可以改留哪一份，也可以整组不动", () => {
    act(() => container.querySelectorAll<HTMLInputElement>("input[type=radio]")[1].click());
    act(() => container.querySelector<HTMLElement>('[aria-label="《乙歌》都留着"]')!.click());
    act(() => button("拿掉多出来的 1 份").click());
    act(() => button("拿掉 1 份").click());
    expect(asked()).toEqual([["local:a2", "a1"]]);
  });

  it("按 Esc 收起问话，什么都不动", () => {
    act(() => button("拿掉多出来的 2 份").click());
    act(() => void window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(button("拿掉 2 份")).toBeUndefined();
    expect(changeLibrary).not.toHaveBeenCalled();
  });
});
