import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { useSearchStore } from "./searchStore";
import { multiSourceResolver } from "@/services/MultiSourceResolver";
import { initialSegmented } from "./search/helpers";
import type { SearchProviderError } from "@/lib/search/onlineSearch";

const mockSongs = [
  {
    id: "1",
    title: "Hello World",
    artist: "Artist A",
    album: "Album X",
    duration: 200,
    cover: "/cover.svg",
    source: "local",
  },
  {
    id: "2",
    title: "Goodbye World",
    artist: "Artist B",
    album: "Album Y",
    duration: 300,
    cover: "/cover.svg",
    source: "local",
  },
  {
    id: "3",
    title: "Hello Again",
    artist: "Artist A",
    album: "Album Z",
    duration: 150,
    cover: "/cover.svg",
    source: "local",
  },
  {
    id: "4",
    title: "Test Song",
    artist: "Artist C",
    album: "Album X",
    duration: 400,
    cover: "/cover.svg",
    source: "local",
  },
  {
    id: "5",
    title: "Another Hello",
    artist: "Artist D",
    album: "Album W",
    duration: 180,
    cover: "/cover.svg",
    source: "local",
  },
  {
    id: "6",
    title: "Long Song",
    artist: "Artist E",
    album: "Album V",
    duration: 500,
    cover: "/cover.svg",
    source: "local",
  },
  {
    id: "7",
    title: "Short Song",
    artist: "Artist F",
    album: "Album U",
    duration: 90,
    cover: "/cover.svg",
    source: "local",
  },
  {
    id: "8",
    title: "Medium Song",
    artist: "Artist G",
    album: "Album T",
    duration: 250,
    cover: "/cover.svg",
    source: "local",
  },
  {
    id: "9",
    title: "Extra Song",
    artist: "Artist H",
    album: "Album S",
    duration: 350,
    cover: "/cover.svg",
    source: "local",
  },
  {
    id: "10",
    title: "Last Song",
    artist: "Artist I",
    album: "Album R",
    duration: 120,
    cover: "/cover.svg",
    source: "local",
  },
  {
    id: "11",
    title: "Bonus Track",
    artist: "Artist J",
    album: "Album Q",
    duration: 220,
    cover: "/cover.svg",
    source: "local",
  },
  {
    id: "12",
    title: "Hidden Gem",
    artist: "Artist K",
    album: "Album P",
    duration: 310,
    cover: "/cover.svg",
    source: "local",
  },
];

describe("searchStore", () => {
  beforeEach(() => {
    useSearchStore.setState({
      query: "",
      results: [],
      page: 1,
      pageSize: 5,
      totalResults: 0,
      searchHistory: [],
      filters: { type: "all", durationRange: null, source: "all" },
      lastSearchSongs: [],
      isSearching: false,
      recentSearches: [],
      searchType: "all",
      isVoiceSearch: false,
      recentCommands: [],
      commandFeedback: null,
    });
  });

  it("search 返回分页结果", () => {
    const store = useSearchStore.getState();
    store.setQuery("Hello");
    useSearchStore.getState().search(mockSongs);
    const state = useSearchStore.getState();
    expect(state.totalResults).toBe(3);
    expect(state.results.length).toBeLessThanOrEqual(5);
    expect(state.page).toBe(1);
  });

  it("setPage 正确切换页面", () => {
    const store = useSearchStore.getState();
    store.setQuery("Song");
    useSearchStore.getState().search(mockSongs);
    let state = useSearchStore.getState();
    expect(state.totalResults).toBe(6);
    expect(state.results.length).toBeGreaterThan(0);

    useSearchStore.getState().setPage(2);
    state = useSearchStore.getState();
    expect(state.page).toBe(2);
  });

  it("searchHistory 正确保存", () => {
    const store = useSearchStore.getState();
    store.setQuery("Hello");
    store.search(mockSongs);
    let history = useSearchStore.getState().searchHistory;
    expect(history).toContain("Hello");

    useSearchStore.getState().setQuery("World");
    useSearchStore.getState().search(mockSongs);
    history = useSearchStore.getState().searchHistory;
    expect(history[0]).toBe("World");
    expect(history.length).toBe(2);
  });

  it("clearHistory 清空历史", () => {
    useSearchStore.getState().addToHistory("test1");
    useSearchStore.getState().addToHistory("test2");
    expect(useSearchStore.getState().searchHistory.length).toBe(2);
    useSearchStore.getState().clearHistory();
    expect(useSearchStore.getState().searchHistory.length).toBe(0);
  });

  it("filter 过滤正确", () => {
    const store = useSearchStore.getState();
    store.setQuery("Artist A");
    store.setFilterType("artist");
    store.search(mockSongs);
    const state = useSearchStore.getState();
    expect(state.totalResults).toBe(2);
    state.results.forEach((song) => {
      expect(song.artist.toLowerCase()).toContain("artist a");
    });
  });

  it("ranks exact title matches before artist and album matches", () => {
    const songs = [
      {
        id: "artist",
        title: "Other",
        artist: "Ocean",
        album: "Blue",
        duration: 200,
        source: "local",
      },
      {
        id: "title",
        title: "Ocean",
        artist: "Someone",
        album: "Blue",
        duration: 200,
        source: "local",
      },
      {
        id: "album",
        title: "Track",
        artist: "Someone",
        album: "Ocean",
        duration: 200,
        source: "local",
      },
    ];

    useSearchStore.getState().setQuery("Ocean");
    useSearchStore.getState().search(songs);

    expect(useSearchStore.getState().results.map((song) => song.id)).toEqual([
      "title",
      "artist",
      "album",
    ]);
  });

  it("keeps the original song corpus when changing pages", () => {
    const store = useSearchStore.getState();
    store.setQuery("Song");
    store.search(mockSongs);

    expect(useSearchStore.getState().totalResults).toBe(6);

    useSearchStore.getState().setPage(2);

    expect(useSearchStore.getState().page).toBe(2);
    expect(useSearchStore.getState().results).toHaveLength(1);
    expect(useSearchStore.getState().totalResults).toBe(6);
  });

  it("filters by source and duration range together", () => {
    const songs = [
      { id: "local-short", title: "Focus", artist: "A", duration: 90, source: "local" },
      { id: "local-medium", title: "Focus", artist: "B", duration: 240, source: "local" },
      { id: "remote-medium", title: "Focus", artist: "C", duration: 260, source: "remote" },
    ];

    const store = useSearchStore.getState();
    store.setQuery("Focus");
    store.setDurationRange({ min: 180, max: 300 });
    store.setSourceFilter("local");
    store.search(songs);

    expect(useSearchStore.getState().results.map((song) => song.id)).toEqual(["local-medium"]);
  });

  it("keeps the five most recent commands without duplicates", () => {
    const store = useSearchStore.getState();
    store.addRecentCommand("/play a");
    store.addRecentCommand("/queue b");
    store.addRecentCommand("/clear");
    store.addRecentCommand("/shuffle");
    store.addRecentCommand("/sleep 10m");
    store.addRecentCommand("/play a");

    expect(useSearchStore.getState().recentCommands).toEqual([
      "/play a",
      "/sleep 10m",
      "/shuffle",
      "/clear",
      "/queue b",
    ]);
  });
});

describe("searchStore online search (S1-S4)", () => {
  beforeEach(() => {
    useSearchStore.setState(useSearchStore.getInitialState(), true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("preserves online results even when title/artist do not contain the literal query substring (S1)", async () => {
    vi.spyOn(multiSourceResolver, "searchOnlineMusicSegmented").mockResolvedValue({
      ...initialSegmented,
      netease: [
        {
          id: "ne-1",
          title: "晴天",
          artist: "周杰伦",
          duration: 269,
          source: "netease",
        },
      ],
      all: [
        {
          id: "ne-1",
          title: "晴天",
          artist: "周杰伦",
          duration: 269,
          source: "netease",
        },
      ],
      providerStatuses: [{ source: "netease", label: "网易云", state: "ok", count: 1 }],
    });

    useSearchStore.getState().setQuery("Jay Chou");
    useSearchStore.getState().search([]);
    await Promise.resolve();
    await Promise.resolve();

    const state = useSearchStore.getState();
    expect(state.results.map((s) => s.id)).toEqual(["ne-1"]);
    expect(state.providerStatuses).toEqual([
      { source: "netease", label: "网易云", state: "ok", count: 1 },
    ]);
  });

  it("merges local and online duplicates into one row with alternateSources (S3)", async () => {
    const localSong = {
      id: "loc-qt",
      title: "晴天",
      artist: "周杰伦",
      duration: 269,
      source: "local",
    };
    const onlineDup = {
      id: "ne-qt",
      title: "晴天",
      artist: "周杰伦",
      duration: 269,
      source: "netease",
    };
    vi.spyOn(multiSourceResolver, "searchOnlineMusicSegmented").mockResolvedValue({
      ...initialSegmented,
      netease: [onlineDup],
      all: [onlineDup],
      providerStatuses: [{ source: "netease", label: "网易云", state: "ok", count: 1 }],
    });

    useSearchStore.getState().setQuery("晴天");
    useSearchStore.getState().search([localSong]);
    await Promise.resolve();
    await Promise.resolve();

    const state = useSearchStore.getState();
    expect(state.results).toHaveLength(1);
    expect(state.results[0].id).toBe("loc-qt");
    expect(state.results[0].alternateSources?.map((s) => s.id)).toEqual(["ne-qt"]);
  });

  it("records providerStatuses and onlineSearchError on failure and retries with forceRefresh (S2)", async () => {
    const err: SearchProviderError = new Error("All enabled music search providers failed");
    err.providerStatuses = [
      { source: "netease", label: "网易云", state: "failed", count: 0, error: "HTTP 503" },
      { source: "qq", label: "QQ 音乐", state: "timeout", count: 0, error: "请求超时" },
    ];
    const spy = vi
      .spyOn(multiSourceResolver, "searchOnlineMusicSegmented")
      .mockRejectedValueOnce(err)
      .mockResolvedValueOnce({
        ...initialSegmented,
        netease: [
          { id: "ne-ok", title: "晴天", artist: "周杰伦", duration: 269, source: "netease" },
        ],
        all: [{ id: "ne-ok", title: "晴天", artist: "周杰伦", duration: 269, source: "netease" }],
        providerStatuses: [{ source: "netease", label: "网易云", state: "ok", count: 1 }],
      });

    useSearchStore.getState().setQuery("晴天");
    useSearchStore.getState().search([]);
    await Promise.resolve();
    await Promise.resolve();

    expect(useSearchStore.getState().onlineSearchError).toBe("在线音源检索失败，请重试");
    expect(useSearchStore.getState().providerStatuses).toHaveLength(2);
    expect(useSearchStore.getState().isSearching).toBe(false);

    useSearchStore.getState().retryOnlineSearch();
    await Promise.resolve();
    await Promise.resolve();

    expect(spy).toHaveBeenLastCalledWith("晴天", expect.objectContaining({ forceRefresh: true }));
    expect(useSearchStore.getState().onlineSearchError).toBeNull();
    expect(useSearchStore.getState().results.map((s) => s.id)).toEqual(["ne-ok"]);
  });

  it("aborts an in-flight search when a new search starts and ignores stale results (S4)", async () => {
    let resolveFirst!: (val: typeof initialSegmented) => void;
    const signals: AbortSignal[] = [];

    vi.spyOn(multiSourceResolver, "searchOnlineMusicSegmented")
      .mockImplementationOnce((_kw, opts) => {
        if (opts?.signal) signals.push(opts.signal);
        return new Promise((res) => {
          resolveFirst = res;
        });
      })
      .mockImplementationOnce(async (_kw, opts) => {
        if (opts?.signal) signals.push(opts.signal);
        return {
          ...initialSegmented,
          netease: [
            { id: "new-1", title: "新歌", artist: "歌手", duration: 200, source: "netease" },
          ],
          all: [{ id: "new-1", title: "新歌", artist: "歌手", duration: 200, source: "netease" }],
          providerStatuses: [{ source: "netease", label: "网易云", state: "ok", count: 1 }],
        };
      });

    useSearchStore.getState().setQuery("旧歌");
    useSearchStore.getState().search([]);
    expect(signals[0]?.aborted).toBe(false);

    useSearchStore.getState().setQuery("新歌");
    useSearchStore.getState().search([]);
    expect(signals[0]?.aborted).toBe(true);
    expect(signals[1]?.aborted).toBe(false);

    await Promise.resolve();
    await Promise.resolve();

    // Late resolution of first request must not overwrite newer search
    resolveFirst({
      ...initialSegmented,
      netease: [{ id: "old-1", title: "旧歌", artist: "歌手", duration: 200, source: "netease" }],
      all: [{ id: "old-1", title: "旧歌", artist: "歌手", duration: 200, source: "netease" }],
    });
    await Promise.resolve();

    expect(useSearchStore.getState().results.map((s) => s.id)).toEqual(["new-1"]);
  });
});
