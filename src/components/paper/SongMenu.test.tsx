import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { songMenu } from "@/lib/songMenu/songMenu";
import { touch } from "@/lib/touch/touchForTest";
import { dismissTopPanel } from "@/store/actions/panelActions";
import { searchArtist } from "@/store/actions/songMenuActions";
import { shownArtist } from "@/lib/library/artistSheet";
import { usePanelStore } from "@/store/panelStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useQueueStore } from "@/store/queueStore";
import { useSearchStore } from "@/store/searchStore";
import { useToastStore } from "@/store/toastStore";
import type { Song } from "@/types/song";
import { SongRow } from "./SideSheet";
import { SongMenu } from "./SongMenu";

const KEY = "vibe_custom_playlists_v1";
const song = (id: string, artist = "甲;乙") =>
  ({ id, title: `歌${id}`, artist, duration: 100, source: "local" }) as Song;

describe("SongMenu", () => {
  let host: HTMLElement;
  let root: Root;
  const onPlay = vi.fn();
  const row = () => host.querySelector<HTMLElement>("[data-song-menu]")!;
  const items = () => [...host.querySelectorAll<HTMLElement>('[role="menuitem"]')];
  const pick = (label: string) =>
    act(async () =>
      items()
        .find((item) => item.textContent!.startsWith(label))!
        .click()
    );
  const open = () =>
    act(async () => {
      row().dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    });
  const playlists = () => JSON.parse(localStorage.getItem(KEY) ?? "[]");
  const undo = () => act(async () => useToastStore.getState().toasts.at(-1)!.action!.run());

  beforeEach(async () => {
    localStorage.clear();
    songMenu.set(null);
    useQueueStore.setState({ queue: [song("1"), song("2")], currentIndex: 0 });
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () =>
      root.render(
        <>
          <SongRow song={song("9")} title="歌9" note="甲、乙" onClick={onPlay} />
          <SongMenu />
        </>
      )
    );
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it("右键打开，下一首放和加到最后各到各的位置", async () => {
    await open();
    expect(items().map((item) => item.textContent)).toEqual([
      "下一首放",
      "加到最后",
      "加进歌单",
      "看歌手2 位",
    ]);
    expect(document.activeElement).toBe(items()[0]);
    await pick("下一首放");
    expect(items()).toHaveLength(0);
    await open();
    await pick("加到最后");
    expect(useQueueStore.getState().queue.map(({ id }) => id)).toEqual(["1", "9", "2", "9"]);
    expect(onPlay).not.toHaveBeenCalled();
  });

  it("看歌手打开这位歌手的那一页，从那里再去网上找", async () => {
    await open();
    await pick("看歌手2 位");
    expect(items().map((item) => item.textContent)).toEqual(["返回", "甲", "乙"]);
    await pick("乙");
    expect(shownArtist.get()).toBe("乙");
    expect(usePanelStore.getState().panels.artist).toBe(true);
    await act(async () => searchArtist("乙"));
    expect(usePanelStore.getState().panels.artist).toBe(false);
    expect(useSearchStore.getState()).toMatchObject({ query: "乙", searchType: "artist" });
    expect(usePanelStore.getState().panels.search).toBe(true);
  });

  it("加进歌单，能撤销；已经在里面的不再加", async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify([{ id: "p", title: "夜里", cover: "", songs: [song("1")], createdAt: 1 }])
    );
    await open();
    await pick("加进歌单");
    await pick("夜里");
    expect(playlists()[0].songs.map((item: Song) => item.id)).toEqual(["1", "9"]);
    await open();
    await pick("加进歌单");
    expect(items()[1].getAttribute("aria-disabled")).toBe("true");
    await undo();
    expect(playlists()[0].songs.map((item: Song) => item.id)).toEqual(["1"]);
  });

  it("还没有歌单时当场新建一张，原来的「全部曲库」不会丢", async () => {
    await open();
    await pick("加进歌单");
    const input = host.querySelector("input")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        input,
        "新的"
      );
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => host.querySelector("form")!.requestSubmit());
    expect(playlists().map((item: { title: string }) => item.title)).toEqual([
      "全部曲库 (默认)",
      "新的",
    ]);
    expect(playlists()[1].songs[0].id).toBe("9");
  });

  it("网上的歌多一项「收进曲库」，收过就没有了", async () => {
    usePlaylistStore.setState({ songs: [], libraryLoadStatus: "ready" });
    const show = () =>
      act(async () =>
        songMenu.set({ song: { ...song("n"), source: "qq" }, x: 0, y: 0, options: {} })
      );
    const labels = () => items().map((item) => item.textContent);
    await show();
    await pick("收进曲库");
    expect(usePlaylistStore.getState().songs.map(({ id }) => id)).toEqual(["n"]);
    await show();
    expect(labels()).not.toContain("收进曲库");
    await undo();
    expect(labels()).toContain("收进曲库");
    usePlaylistStore.setState({ songs: [], libraryLoadStatus: "idle" });
  });

  it("Esc 只关菜单，不关下面的面板", async () => {
    usePanelStore.getState().openPanel("dnaJournal");
    await open();
    await act(async () => void dismissTopPanel());
    expect(items()).toHaveLength(0);
    expect(usePanelStore.getState().panels.dnaJournal).toBe(true);
  });

  it("手机上长按打开，抬手不会点中；一滑就不算", async () => {
    vi.useFakeTimers();
    touch(row(), "start", 50, 50, 0);
    touch(row(), "move", 50, 70, 100);
    await act(async () => vi.advanceTimersByTime(600));
    expect(items()).toHaveLength(0);
    touch(row(), "end", 50, 70, 700);

    touch(row(), "start", 50, 50, 1000);
    await act(async () => vi.advanceTimersByTime(600));
    expect(items().length).toBeGreaterThan(0);
    expect(touch(row(), "end", 50, 50, 1700).defaultPrevented).toBe(true);
  });
});
