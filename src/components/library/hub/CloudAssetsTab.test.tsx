import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hasLibraryLayer } from "@/lib/library/layers";
import { readSavedPlaylists } from "@/lib/library/savedPlaylists";
import { seenPlaylists } from "@/store/actions/playlistImportActions";
import { usePanelStore } from "@/store/panelStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useUserAccountStore, type CloudPlaylist } from "@/store/userAccountStore";
import { CloudAssetsTab } from "./CloudAssetsTab";

const playlist = (id: string, name: string, trackCount: number): CloudPlaylist => ({
  id,
  name,
  trackCount,
  coverImgUrl: "",
  playCount: 0,
  isHeart: false,
  source: "netease",
});
const track = (id: string, name: string) => ({ id, name, artist: "甲", duration: 100 });
const TRACKS: Record<string, unknown[]> = {
  p1: [track("1", "晴天"), track("2", "夜曲")],
  p2: [track("2", "夜曲"), track("3", "稻香")],
};

describe("CloudAssetsTab", () => {
  let host: HTMLDivElement;
  let root: Root;
  const fetchMock = vi.fn(async (url: string) => {
    const id = new URL(url, "http://localhost").searchParams.get("id") ?? "";
    const songs = TRACKS[id];
    return {
      ok: Boolean(songs),
      json: async () => (songs ? { songs } : { message: "歌单不存在" }),
    };
  });

  const word = (text: string) =>
    [...host.querySelectorAll("button")].find(
      (button) => button.textContent === text || button.getAttribute("aria-label") === text
    );
  const click = (text: string) => act(async () => word(text)?.click());
  const region = (name: string) => host.querySelector(`section[aria-label="${name}"]`);

  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal("fetch", fetchMock);
    useUserAccountStore.setState(useUserAccountStore.getInitialState(), true);
    usePlaylistStore.setState(usePlaylistStore.getInitialState(), true);
    usePanelStore.setState(usePanelStore.getInitialState(), true);
    seenPlaylists.set(new Map());
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  });

  const showLoggedIn = async () => {
    useUserAccountStore.setState({
      neteaseUser: { loggedIn: true, nickname: "小林" },
      userPlaylists: [playlist("p1", "开车听", 2), playlist("p2", "睡前", 3)],
    });
    await act(async () => root.render(<CloudAssetsTab />));
  };

  it("offers a login only where one works, and opens that platform", async () => {
    await act(async () => root.render(<CloudAssetsTab />));
    expect(region("汽水音乐")?.textContent).toContain("现在还接不上");
    expect(region("汽水音乐")?.querySelector("button")).toBeNull();
    expect(region("账号里的歌")).toBeNull();

    await click("登录，QQ 音乐");
    expect(useUserAccountStore.getState().activePlatform).toBe("qq");
    expect(usePanelStore.getState().panels.accountCenter).toBe(true);
  });

  it("lists songs from the account once read, each only once", async () => {
    await showLoggedIn();
    expect(region("网易云")?.textContent).toContain("小林，2 张歌单");
    expect(fetchMock).not.toHaveBeenCalled();

    await click("全部读出来");
    const rows = region("账号里的歌")!.querySelectorAll("[data-library-song-id]");
    expect(rows).toHaveLength(3);
    expect(rows[1].textContent).toContain("在「开车听」等 2 张里");

    await act(async () =>
      usePlaylistStore.setState({
        songs: [{ id: "1", title: "晴天", artist: "甲", duration: 1, source: "local" }],
      })
    );
    await click("曲库里还没有的");
    expect(region("账号里的歌")!.querySelectorAll("[data-library-song-id]")).toHaveLength(2);
  });

  it("opens a playlist, says what is missing, imports it and goes back on Escape", async () => {
    await showLoggedIn();
    await act(async () => host.querySelectorAll<HTMLElement>("[data-playlist-cover]")[1].click());
    const page = host.querySelector('article[aria-label="睡前"]');
    expect(page?.textContent).toContain("平台写着 3 首，其中 1 首已下架或读不到");

    await click("导入");
    const [saved] = readSavedPlaylists();
    expect(saved).toMatchObject({
      title: "睡前",
      origin: { platform: "netease", id: "p2", via: "account" },
    });
    expect(word("更新已导入的那张")).toBeDefined();

    await act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(host.querySelector("article")).toBeNull();
    expect(region("网易云")?.textContent).toContain("已导入");
  });

  it("stops picking on the first Escape and leaves the playlist on the second", async () => {
    await showLoggedIn();
    await act(async () => host.querySelectorAll<HTMLElement>("[data-playlist-cover]")[0].click());
    const page = () => host.querySelector("article");
    const escape = () =>
      act(async () => {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
      });
    const pickWord = [...page()!.querySelectorAll("button")].find(
      ({ textContent }) => textContent === "选几首"
    );
    await act(async () => pickWord?.click());
    expect(page()?.textContent).toContain("选了 0 首");
    await escape();
    expect(page()?.textContent).not.toContain("选了");
    await escape();
    expect(page()).toBeNull();
  });

  it("leaves Escape alone while its tab is tucked away", async () => {
    await showLoggedIn();
    await act(async () => host.querySelectorAll<HTMLElement>("[data-playlist-cover]")[0].click());
    expect(hasLibraryLayer()).toBe(true);
    host.hidden = true;
    expect(hasLibraryLayer()).toBe(false);
    await act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(host.querySelector("article")).not.toBeNull();
  });

  it("says why a playlist could not be read", async () => {
    TRACKS.p2 = undefined as never;
    await showLoggedIn();
    await act(async () => host.querySelectorAll<HTMLElement>("[data-playlist-cover]")[1].click());
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("歌单不存在");
  });
});
