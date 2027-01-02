import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSongDrag } from "@/hooks/useSongDrag";
import { readSavedPlaylists, writeSavedPlaylists } from "@/lib/library/savedPlaylists";
import { useToastStore } from "@/store/toastStore";
import type { Song } from "@/types/song";
import { DragGhost, PlaylistTray } from "./PlaylistTray";

const song = (id: string): Song => ({
  id,
  title: `歌${id}`,
  artist: "某人",
  album: "",
  duration: 200,
  source: "local",
});
const onPlay = vi.fn();

function Rows() {
  const drag = useSongDrag((id) => [song(id), song("2")]);
  return (
    <>
      <div {...drag.rowsProps}>
        <button data-library-song-id="1" onClick={onPlay}>
          歌
        </button>
      </div>
      {drag.songs && (
        <>
          <PlaylistTray songs={drag.songs} isDragging onClose={drag.cancel} />
          <DragGhost songs={drag.songs} ghostRef={drag.ghostRef} />
        </>
      )}
    </>
  );
}

describe("把歌放进歌单", () => {
  let host: HTMLDivElement;
  let root: Root;
  const tray = () => document.querySelector("[data-playlist-tray]");
  const spine = (id: string) =>
    document.querySelector<HTMLElement>(`[data-playlist-tray] [data-playlist-id="${id}"]`)!;
  const songsOf = (id: string) =>
    readSavedPlaylists()
      .find((item) => item.id === id)!
      .songs.map((item) => item.id);
  const fire = (target: EventTarget, type: string, x: number) =>
    act(async () => {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x });
      Object.defineProperty(event, "pointerType", { value: "mouse" });
      target.dispatchEvent(event);
    });
  const row = () => host.querySelector("[data-library-song-id]")!;

  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    useToastStore.setState({ toasts: [] });
    writeSavedPlaylists([
      { id: "default-favorites", title: "全部", songs: [] },
      { id: "a", title: "夜路", songs: [song("2")] },
    ]);
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => root.render(<Rows />));
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
  });

  const dropOn = async (target: Element | null) => {
    document.elementFromPoint = () => target;
    await fire(window, "pointerup", 60);
  };

  it("走不到 8 像素不算拖", async () => {
    await fire(row(), "pointerdown", 0);
    await fire(window, "pointermove", 5);
    expect(tray()).toBeNull();
    await fire(window, "pointerup", 5);
  });

  it("放到一张上就加进去，跳过已有的，能撤销，不会顺手播放", async () => {
    await fire(row(), "pointerdown", 0);
    await fire(window, "pointermove", 40);
    expect(tray()).not.toBeNull();
    expect(spine("default-favorites")).toBeNull();
    // 浏览器放手后紧跟着补一次点击
    window.addEventListener(
      "pointerup",
      () => queueMicrotask(() => (row() as HTMLElement).click()),
      {
        once: true,
      }
    );
    await dropOn(spine("a"));
    expect(onPlay).not.toHaveBeenCalled();
    expect(tray()).toBeNull();
    expect(songsOf("a")).toEqual(["2", "1"]);
    const toast = useToastStore.getState().toasts.at(-1)!;
    expect(toast.message).toContain("1 首本来就在里面");
    await act(async () => toast.action!.run());
    expect(songsOf("a")).toEqual(["2"]);
  });

  it("按 Esc 或放在空处就放弃", async () => {
    await fire(row(), "pointerdown", 0);
    await fire(window, "pointermove", 40);
    // 曲库也在 window 上听 Esc，这一下不能再传给它
    const libraryEsc = vi.fn();
    window.addEventListener("keydown", libraryEsc, true);
    await act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    window.removeEventListener("keydown", libraryEsc, true);
    expect(libraryEsc).not.toHaveBeenCalled();
    expect(tray()).toBeNull();
    // 手还按着，松开时补来的点击也不算
    window.addEventListener(
      "pointerup",
      () => queueMicrotask(() => (row() as HTMLElement).click()),
      { once: true }
    );
    await fire(window, "pointerup", 40);
    expect(onPlay).not.toHaveBeenCalled();

    await fire(row(), "pointerdown", 0);
    await fire(window, "pointermove", 40);
    await dropOn(null);
    expect(tray()).toBeNull();
    expect(songsOf("a")).toEqual(["2"]);
  });

  it("放在「新建一张」上先起名字", async () => {
    await fire(row(), "pointerdown", 0);
    await fire(window, "pointermove", 40);
    await dropOn(spine("new"));
    expect(tray()?.querySelector("input")).not.toBeNull();
  });
});
