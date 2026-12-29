/* eslint-disable @typescript-eslint/no-explicit-any */
// 测试桩（React/Store mock、部分状态对象）用宽松类型是刻意的，收紧只会引入与被测逻辑无关的噪音
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { LxMusicSearchTab } from "./LxMusicSearchTab";
import { useDataManagerStore } from "@/store/useDataManagerStore";
import { usePanelStore } from "@/store/panelStore";
import { useSearchStore } from "@/store/searchStore";
import { useUserAccountStore } from "@/store/userAccountStore";
import { songMenu } from "@/lib/songMenu/songMenu";

const searchOnlineMusicSegmentedMock = vi.hoisted(() =>
  vi.fn().mockResolvedValue({
    all: [
      {
        id: "song-1",
        title: "晴天",
        artist: "周杰伦",
        album: "叶惠美",
        duration: 269,
        cover: "/default-cover.svg",
        source: "kuwo",
      },
    ],
  })
);

const playQueueMock = vi.hoisted(() => vi.fn());

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function makeSong(id: string, title: string) {
  return {
    id,
    title,
    artist: "测试歌手",
    album: "测试专辑",
    duration: 180,
    cover: "/default-cover.svg",
    source: "netease",
  };
}

vi.mock("framer-motion", () => ({
  motion: new Proxy(
    {},
    {
      get: (_, prop: string) => {
        return ({ children, ...props }: any) => React.createElement(prop, props, children);
      },
    }
  ),
  AnimatePresence: ({ children }: any) => <>{children}</>,
}));

vi.mock("@/store/audioStore", () => {
  const state = { playSong: vi.fn(), playQueue: playQueueMock };
  return { useAudioStore: (selector: (input: typeof state) => unknown) => selector(state) };
});

vi.mock("@/store/queueStore", () => {
  const state = { addToQueue: vi.fn(), insertNext: vi.fn() };
  return { useQueueStore: (selector: (input: typeof state) => unknown) => selector(state) };
});

vi.mock("@/store/playlistStore", () => {
  const state = { addSong: vi.fn(), importSongs: vi.fn() };
  return {
    usePlaylistStore: (selector: (input: typeof state) => unknown) => selector(state),
  };
});

vi.mock("@/store/useOfflineDownloadStore", () => {
  const state = {
    addBatchDownloads: vi.fn(),
    isSongOffline: () => false,
    offlineRecords: [],
    offlineSongIds: new Set(),
  };
  return {
    useOfflineDownloadStore: (selector: (input: typeof state) => unknown) => selector(state),
  };
});

vi.mock("@/services/MultiSourceResolver", () => ({
  multiSourceResolver: {
    searchOnlineMusicSegmented: searchOnlineMusicSegmentedMock,
  },
}));

vi.mock("@/lib/sources/lxRunner", () => ({
  LXRunner: {
    search: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock("@/store/sourceConfigStore", () => {
  const state = {
    lxScripts: [],
    openManagementModal: vi.fn(),
    resolutionMode: "auto",
    setResolutionMode: vi.fn(),
  };
  const fn: any = (selector?: (input: typeof state) => unknown) =>
    selector ? selector(state) : state;
  fn.getState = () => state;
  return {
    useSourceConfigStore: fn,
  };
});

describe("LxMusicSearchTab", () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    useDataManagerStore.setState(useDataManagerStore.getInitialState(), true);
    useSearchStore.setState(useSearchStore.getInitialState(), true);
    searchOnlineMusicSegmentedMock.mockClear();
    useUserAccountStore.setState(useUserAccountStore.getInitialState(), true);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    vi.unstubAllGlobals();
  });

  it("renders search input and all source tabs correctly", async () => {
    await act(async () => {
      root.render(<LxMusicSearchTab />);
    });

    const words = [...container.querySelectorAll("button")].map((button) => button.textContent);
    expect(words).toEqual(
      expect.arrayContaining(["搜歌", "搜歌单", "全部平台", "网易云", "QQ 音乐", "酷我", "洛雪源"])
    );
    expect(container.querySelector('[data-state="locked"]')?.textContent).toContain(
      "登录一个平台就能搜"
    );
    // 没搜过就没有「最近搜过」，也不替人先搜一次
    expect(container.textContent).not.toContain("最近搜过");
    expect(searchOnlineMusicSegmentedMock).not.toHaveBeenCalled();
  });

  it("shows a distinct request error and retries a rejected song search with the current query and platform", async () => {
    const query = "retry-song-query-981";
    useDataManagerStore.setState({
      keyword: query,
      activeSourceTab: "netease",
      searchMode: "songs",
      songResults: [],
      playlistResults: [],
    });
    useUserAccountStore.setState({ neteaseUser: { loggedIn: true } });

    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("network unavailable"))
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ songs: [] }) });
    vi.stubGlobal("fetch", fetchMock);

    await act(async () => {
      root.render(<LxMusicSearchTab />);
    });
    const searchButton = container.querySelector<HTMLButtonElement>('button[type="submit"]');
    await act(async () => {
      searchButton?.click();
    });

    expect(container.querySelector('[role="alert"]')?.textContent).toContain("没搜成");

    const retryButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("再搜一次")
    );
    await act(async () => {
      retryButton?.click();
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1][0])).toContain(encodeURIComponent(query));
    expect(String(fetchMock.mock.calls[1][0])).toContain("/api/search");
    expect(container.textContent).toContain(`没有找到「${query}」`);
  });

  it("shows the retry state when aggregate providers fail, then shows empty after an empty success", async () => {
    useDataManagerStore.setState({
      keyword: "aggregate-retry-query-983",
      activeSourceTab: "all",
      searchMode: "songs",
      songResults: [],
      playlistResults: [],
    });

    searchOnlineMusicSegmentedMock.mockReset();
    searchOnlineMusicSegmentedMock
      .mockRejectedValueOnce(new Error("all aggregate providers failed"))
      .mockResolvedValueOnce({ all: [] } as any);

    await act(async () => {
      root.render(<LxMusicSearchTab />);
    });

    await act(async () => {
      useUserAccountStore.setState({
        neteaseUser: { ...useUserAccountStore.getState().neteaseUser, loggedIn: true },
      });
    });
    const searchButton = container.querySelector<HTMLButtonElement>('button[type="submit"]');
    await act(async () => {
      searchButton?.click();
    });

    expect(searchOnlineMusicSegmentedMock).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("没搜成");

    const retryButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("再搜一次")
    );
    await act(async () => {
      retryButton?.click();
    });

    expect(searchOnlineMusicSegmentedMock).toHaveBeenCalledTimes(2);
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.textContent).toContain("没有找到「aggregate-retry-query-983」");
  });

  it("treats non-OK playlist responses as errors and retries with the current query, platform, and mode", async () => {
    const query = "retry-playlist-query-982";
    useDataManagerStore.setState({
      keyword: query,
      activeSourceTab: "netease",
      searchMode: "playlists",
      songResults: [],
      playlistResults: [],
    });
    useUserAccountStore.setState({ neteaseUser: { loggedIn: true } });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({}) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ playlists: [] }) });
    vi.stubGlobal("fetch", fetchMock);

    await act(async () => {
      root.render(<LxMusicSearchTab />);
    });
    const searchButton = container.querySelector<HTMLButtonElement>('button[type="submit"]');
    await act(async () => {
      searchButton?.click();
    });

    expect(container.querySelector('[role="alert"]')?.textContent).toContain("没搜成");

    const retryButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("再搜一次")
    );
    await act(async () => {
      retryButton?.click();
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const retriedUrl = String(fetchMock.mock.calls[1][0]);
    expect(retriedUrl).toContain("/api/playlist/search");
    expect(retriedUrl).toContain(encodeURIComponent(query));
    expect(retriedUrl).toContain("source=netease");
    expect(container.textContent).toContain(`没有找到叫「${query}」的歌单`);
  });

  it("keeps the account login action available when a source is locked", async () => {
    await act(async () => {
      root.render(<LxMusicSearchTab />);
    });

    const loginButton = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent === "登录"
    );
    await act(async () => {
      loginButton?.click();
    });

    expect(usePanelStore.getState().panels.accountCenter).toBe(true);
  });

  it("ignores an older resolve after a newer keyword and source-tab search succeeds", async () => {
    const oldRequest = deferred<any>();
    const newRequest = deferred<any>();
    const oldQuery = "stale-resolve-old-query-101";
    const newQuery = "stale-resolve-new-query-101";

    useDataManagerStore.setState({
      keyword: oldQuery,
      activeSourceTab: "all",
      searchMode: "songs",
      songResults: [],
      playlistResults: [],
    });
    searchOnlineMusicSegmentedMock.mockReset().mockReturnValueOnce(oldRequest.promise);
    const fetchMock = vi.fn().mockReturnValueOnce(newRequest.promise);
    vi.stubGlobal("fetch", fetchMock);

    await act(async () => root.render(<LxMusicSearchTab />));
    await act(async () => {
      useUserAccountStore.setState({ neteaseUser: { loggedIn: true } as any });
    });

    const searchButton = container.querySelector<HTMLButtonElement>('button[type="submit"]');
    await act(async () => searchButton?.click());

    await act(async () => {
      useDataManagerStore.setState({ keyword: newQuery });
    });
    const neteaseTab = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("网易云")
    );
    await act(async () => neteaseTab?.click());

    await act(async () => {
      newRequest.resolve({
        ok: true,
        status: 200,
        json: async () => ({ songs: [makeSong("new-result", "新查询结果")] }),
      });
      await newRequest.promise;
    });
    expect(useDataManagerStore.getState().songResults.map((song) => song.id)).toEqual([
      "new-result",
    ]);

    await act(async () => {
      oldRequest.resolve({ all: [makeSong("old-result", "旧查询结果")] });
      await oldRequest.promise;
    });

    expect(useDataManagerStore.getState().songResults.map((song) => song.id)).toEqual([
      "new-result",
    ]);
    expect(container.textContent).toContain("新查询结果");
    expect(container.textContent).not.toContain("旧查询结果");
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(encodeURIComponent(newQuery)),
      expect.any(Object)
    );
  });

  it("ignores an older rejection after a newer keyword and mode search succeeds", async () => {
    const oldRequest = deferred<any>();
    const newRequest = deferred<any>();
    const newQuery = "stale-reject-new-query-102";

    useDataManagerStore.setState({
      keyword: "stale-reject-old-query-102",
      activeSourceTab: "all",
      searchMode: "songs",
      songResults: [],
      playlistResults: [],
    });
    searchOnlineMusicSegmentedMock.mockReset().mockReturnValueOnce(oldRequest.promise);
    vi.stubGlobal("fetch", vi.fn().mockReturnValueOnce(newRequest.promise));

    await act(async () => root.render(<LxMusicSearchTab />));
    await act(async () => {
      useUserAccountStore.setState({ neteaseUser: { loggedIn: true } as any });
    });

    const searchButton = container.querySelector<HTMLButtonElement>('button[type="submit"]');
    await act(async () => searchButton?.click());
    await act(async () => {
      useDataManagerStore.setState({ keyword: newQuery });
    });
    const playlistModeButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("搜歌单")
    );
    await act(async () => playlistModeButton?.click());

    await act(async () => {
      newRequest.resolve({ ok: true, status: 200, json: async () => ({ playlists: [] }) });
      await newRequest.promise;
    });
    expect(container.querySelector('[data-state="empty"]')).not.toBeNull();

    await act(async () => {
      oldRequest.reject(new Error("stale request rejected"));
      await oldRequest.promise.catch(() => undefined);
    });

    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.querySelector('[data-state="empty"]')).not.toBeNull();
    expect(useDataManagerStore.getState().searchMode).toBe("playlists");
  });

  it("keeps the loading state while the latest mode search is still pending", async () => {
    const oldRequest = deferred<any>();
    const newRequest = deferred<any>();

    useDataManagerStore.setState({
      keyword: "stale-finally-old-query-103",
      activeSourceTab: "all",
      searchMode: "songs",
      songResults: [],
      playlistResults: [],
    });
    searchOnlineMusicSegmentedMock.mockReset().mockReturnValueOnce(oldRequest.promise);
    vi.stubGlobal("fetch", vi.fn().mockReturnValueOnce(newRequest.promise));

    await act(async () => root.render(<LxMusicSearchTab />));
    await act(async () => {
      useUserAccountStore.setState({ neteaseUser: { loggedIn: true } as any });
    });

    const searchButton = container.querySelector<HTMLButtonElement>('button[type="submit"]');
    await act(async () => searchButton?.click());
    const playlistModeButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("搜歌单")
    );
    await act(async () => playlistModeButton?.click());

    expect(container.querySelector('[data-state="loading"]')).not.toBeNull();

    await act(async () => {
      oldRequest.resolve({ all: [makeSong("stale-result", "过期结果")] });
      await oldRequest.promise;
    });

    expect(container.querySelector('[data-state="loading"]')).not.toBeNull();

    await act(async () => {
      newRequest.resolve({ ok: true, status: 200, json: async () => ({ playlists: [] }) });
      await newRequest.promise;
    });
    expect(container.querySelector('[data-state="loading"]')).toBeNull();
  });

  it("invalidates a pending request when the keyword input changes", async () => {
    const oldRequest = deferred<any>();
    useDataManagerStore.setState({
      keyword: "edit-keyword-old-query-104",
      activeSourceTab: "all",
      searchMode: "songs",
      songResults: [],
      playlistResults: [],
    });
    searchOnlineMusicSegmentedMock.mockReset().mockReturnValueOnce(oldRequest.promise);

    await act(async () => root.render(<LxMusicSearchTab />));
    await act(async () => {
      useUserAccountStore.setState({ neteaseUser: { loggedIn: true } as any });
    });
    const searchButton = container.querySelector<HTMLButtonElement>('button[type="submit"]');
    await act(async () => searchButton?.click());

    const input = container.querySelector<HTMLInputElement>('input[type="text"]');
    expect(input).not.toBeNull();
    await act(async () => {
      const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      valueSetter?.call(input, "edit-keyword-new-query-104");
      input?.dispatchEvent(new Event("input", { bubbles: true }));
    });

    await act(async () => {
      oldRequest.resolve({ all: [makeSong("edit-stale-result", "编辑前旧结果")] });
      await oldRequest.promise;
    });

    expect(useDataManagerStore.getState().keyword).toBe("edit-keyword-new-query-104");
    expect(useDataManagerStore.getState().songResults).toEqual([]);
    expect(container.textContent).not.toContain("编辑前旧结果");
  });

  it("invalidates a pending request when the clear-keyword control is used", async () => {
    const oldRequest = deferred<any>();
    useDataManagerStore.setState({
      keyword: "clear-keyword-old-query-105",
      activeSourceTab: "all",
      searchMode: "songs",
      songResults: [],
      playlistResults: [],
    });
    searchOnlineMusicSegmentedMock.mockReset().mockReturnValueOnce(oldRequest.promise);

    await act(async () => root.render(<LxMusicSearchTab />));
    await act(async () => {
      useUserAccountStore.setState({ neteaseUser: { loggedIn: true } as any });
    });
    const searchButton = container.querySelector<HTMLButtonElement>('button[type="submit"]');
    await act(async () => searchButton?.click());

    const input = container.querySelector<HTMLInputElement>('input[type="text"]');
    const clearButton = input?.parentElement?.querySelectorAll("button")[0];
    expect(clearButton).toBeDefined();
    await act(async () => clearButton?.click());

    await act(async () => {
      oldRequest.resolve({ all: [makeSong("clear-stale-result", "清空前旧结果")] });
      await oldRequest.promise;
    });

    expect(useDataManagerStore.getState().keyword).toBe("");
    expect(useDataManagerStore.getState().songResults).toEqual([]);
    expect(container.textContent).not.toContain("清空前旧结果");
  });

  it("does not let an unmounted search instance overwrite results after remount", async () => {
    const oldRequest = deferred<any>();
    const newRequest = deferred<any>();
    useDataManagerStore.setState({
      keyword: "unmount-old-query-106",
      activeSourceTab: "all",
      searchMode: "songs",
      songResults: [],
      playlistResults: [],
    });
    searchOnlineMusicSegmentedMock
      .mockReset()
      .mockReturnValueOnce(oldRequest.promise)
      .mockReturnValueOnce(newRequest.promise);

    await act(async () => root.render(<LxMusicSearchTab />));
    await act(async () => {
      useUserAccountStore.setState({ neteaseUser: { loggedIn: true } as any });
    });
    const firstSearchButton = container.querySelector<HTMLButtonElement>('button[type="submit"]');
    await act(async () => firstSearchButton?.click());
    await act(async () => root.unmount());

    useDataManagerStore.setState({
      keyword: "unmount-new-query-106",
      activeSourceTab: "all",
      searchMode: "songs",
      songResults: [],
      playlistResults: [],
    });
    useUserAccountStore.setState({ neteaseUser: { loggedIn: false } as any });
    root = createRoot(container);
    await act(async () => root.render(<LxMusicSearchTab />));
    await act(async () => {
      useUserAccountStore.setState({ neteaseUser: { loggedIn: true } as any });
    });
    const secondSearchButton = container.querySelector<HTMLButtonElement>('button[type="submit"]');
    await act(async () => secondSearchButton?.click());

    await act(async () => {
      oldRequest.resolve({ all: [makeSong("unmounted-stale", "卸载前旧结果")] });
      await oldRequest.promise;
    });
    expect(useDataManagerStore.getState().songResults).toEqual([]);
    expect(container.querySelector('[data-state="loading"]')).not.toBeNull();

    await act(async () => {
      newRequest.resolve({ all: [makeSong("remounted-current", "重新挂载新结果")] });
      await newRequest.promise;
    });

    expect(useDataManagerStore.getState().songResults.map((song) => song.id)).toEqual([
      "remounted-current",
    ]);
    expect(container.textContent).toContain("重新挂载新结果");
    expect(container.textContent).not.toContain("卸载前旧结果");
  });

  it("deduplicates aggregate results, displays provider statuses, and expands alternate sources", async () => {
    useDataManagerStore.setState({
      keyword: "dedupe-aggregate-107",
      activeSourceTab: "all",
      searchMode: "songs",
      songResults: [],
      playlistResults: [],
    });
    useUserAccountStore.setState({ neteaseUser: { loggedIn: true } as any });

    const altSong = {
      id: "qq-dup",
      title: "晴天",
      artist: "周杰伦",
      album: "叶惠美",
      duration: 269,
      cover: "/default-cover.svg",
      source: "qq" as const,
    };
    searchOnlineMusicSegmentedMock.mockReset().mockResolvedValueOnce({
      all: [
        {
          id: "ne-dup",
          title: "晴天",
          artist: "周杰伦",
          album: "叶惠美",
          duration: 269,
          cover: "/default-cover.svg",
          source: "netease",
        },
        altSong,
      ],
      providerStatuses: [
        { source: "netease", label: "网易云", state: "ok", count: 1 },
        { source: "qq", label: "QQ 音乐", state: "ok", count: 1 },
      ],
    });

    await act(async () => root.render(<LxMusicSearchTab />));
    const searchButton = container.querySelector<HTMLButtonElement>('button[type="submit"]');
    await act(async () => searchButton?.click());

    expect(container.querySelectorAll("[data-library-song-id]")).toHaveLength(1);
    const statusBar = container.querySelector('[data-testid="search-provider-status"]');
    expect(statusBar?.textContent).toContain("网易云 1 条");
    expect(statusBar?.textContent).toContain("QQ 音乐 1 条");

    expect(container.textContent).toContain("另有 1 个来源");

    await act(async () =>
      container.querySelector<HTMLButtonElement>('[aria-label="更多 晴天"]')?.click()
    );
    const items = songMenu.get()?.options.after ?? [];
    expect(items.map(({ label }) => label)).toEqual(
      expect.arrayContaining(["收藏", "放QQ 音乐的这一版", "在网上搜这位歌手", "下载到本机"])
    );
    items.find(({ label }) => label.startsWith("放"))?.run();
    expect(playQueueMock).toHaveBeenCalledWith([expect.objectContaining({ id: "qq-dup" })], 0);
  });

  it("remembers real searches and searches them again on click", async () => {
    useDataManagerStore.setState({ keyword: "recent-query-108" });
    useUserAccountStore.setState({ neteaseUser: { loggedIn: true } as any });
    searchOnlineMusicSegmentedMock.mockReset().mockResolvedValue({ all: [] } as any);
    await act(async () => root.render(<LxMusicSearchTab />));
    await act(async () =>
      container.querySelector<HTMLButtonElement>('button[type="submit"]')?.click()
    );
    expect(useSearchStore.getState().recentSearches).toEqual(["recent-query-108"]);

    await act(async () => useDataManagerStore.setState({ keyword: "别的" }));
    const again = [...container.querySelectorAll("button")].find(
      ({ textContent }) => textContent === "recent-query-108"
    );
    await act(async () => again?.click());
    expect(useDataManagerStore.getState().keyword).toBe("recent-query-108");
  });

  it("says plainly which platforms cannot be searched instead of offering a login", async () => {
    useUserAccountStore.setState({ neteaseUser: { loggedIn: true } as any });
    await act(async () => root.render(<LxMusicSearchTab />));
    const choose = async (word: string) => {
      const tab = [...container.querySelectorAll("button")].find(
        ({ textContent }) => textContent === word
      );
      await act(async () => tab?.click());
      return container.querySelector('[data-state="locked"]')?.textContent;
    };
    expect(await choose("咪咕")).toContain("咪咕现在接不上");
    expect(await choose("酷狗")).toContain("登录酷狗后才能搜");
    expect(await choose("搜歌单")).toContain("酷狗还不能搜歌单");
  });

  it("asks to log in again when the platform says the login expired", async () => {
    useDataManagerStore.setState({ keyword: "expired-109", activeSourceTab: "qq" });
    useUserAccountStore.setState({ qqUser: { loggedIn: true } as any });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 401 }));
    await act(async () => root.render(<LxMusicSearchTab />));
    await act(async () =>
      container.querySelector<HTMLButtonElement>('button[type="submit"]')?.click()
    );
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("QQ 音乐的登录过期了");
  });
});
