import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SmartPlaylist } from "@/store/smartPlaylistStore";
import type { Song } from "@/types/song";

const songs: Song[] = [
  {
    id: "s1",
    title: "Midnight City",
    artist: "M83",
    album: "Hurry Up",
    genre: "Synthpop",
    duration: 245,
    source: "local",
    playCount: 12,
  },
  {
    id: "s2",
    title: "Intro",
    artist: "The xx",
    album: "xx",
    genre: "Indie",
    duration: 130,
    source: "local",
    playCount: 2,
  },
];

const setQueue = vi.hoisted(() => vi.fn());

const customPlaylist: SmartPlaylist = {
  id: "playlist-1",
  name: "Night drive",
  type: "custom",
  rules: [
    {
      id: "rule-1",
      field: "artist",
      operator: "contains",
      value: "M83",
    },
  ],
  isEnabled: true,
  lastUpdated: 0,
  songCount: 1,
};

type EmotionStoreSnapshot = {
  emotionMap: Record<string, { x: number; y: number }>;
};

vi.mock("@/store/playlistStore", () => ({
  usePlaylistStore: (selector: (state: { songs: typeof songs }) => unknown) => selector({ songs }),
}));

vi.mock("@/store/emotionStore", () => ({
  useEmotionStore: (selector: (state: EmotionStoreSnapshot) => unknown) =>
    selector({ emotionMap: {} }),
}));

vi.mock("@/store/audioStore", () => ({
  useAudioStore: {
    getState: () => ({
      playQueue: vi.fn(),
    }),
  },
}));

vi.mock("@/store/queueStore", () => ({
  useQueueStore: {
    getState: () => ({
      queue: [songs[1]],
      setQueue,
    }),
  },
}));

vi.mock("@/components/shared/GlassToast", () => ({
  toast: {
    info: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
  },
}));

vi.mock("@/store/smartPlaylistStore", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/store/smartPlaylistStore")>();

  const state = {
    customPlaylists: [customPlaylist],
    createSmartPlaylist: vi.fn(),
    deleteSmartPlaylist: vi.fn(),
    addRule: vi.fn(),
    deleteRule: vi.fn(),
    generatePlaylist: (playlist: SmartPlaylist) =>
      playlist.rules.length === 0 ? songs : songs.filter((song) => song.artist === "M83"),
    exportPlaylist: vi.fn(),
    importPlaylist: vi.fn(),
    getDefaultSmartPlaylists: () =>
      actual.useSmartPlaylistStore.getInitialState().getDefaultSmartPlaylists(),
  };

  return {
    ...actual,
    useSmartPlaylistStore: (selector?: (snapshot: typeof state) => unknown) =>
      selector ? selector(state) : state,
  };
});

afterEach(() => {
  document.body.innerHTML = "";
});

describe("SmartPlaylistPanel", () => {
  it("shows every tab and system list in Chinese", async () => {
    const { SmartPlaylistPanel } = await import("./SmartPlaylistPanel");
    const container = document.body.appendChild(document.createElement("div"));
    const root = createRoot(container);
    await act(async () => root.render(<SmartPlaylistPanel isOpen onClose={() => undefined} />));

    for (const name of ["最近添加", "常听的歌", "从未播放", "平静舒服"]) {
      expect(container.textContent).toContain(name);
    }
    for (const tab of ["现成的", "自己定规则", "导入导出"]) {
      const button = [...container.querySelectorAll("button")].find(
        (item) => item.textContent?.trim() === tab
      );
      await act(async () => button?.click());
      const copy = container.textContent?.replace(/M3U8?|PLS|XSPF|WPL|TXT|Night drive|M83/g, "");
      expect(copy).not.toMatch(/[A-Za-z]{3,}/);
    }
    await act(async () => root.unmount());
  });

  it("选一个歌单文件就找出曲库里有的歌，没找到的写出来", async () => {
    const { SmartPlaylistPanel } = await import("./SmartPlaylistPanel");
    const container = document.body.appendChild(document.createElement("div"));
    const root = createRoot(container);
    await act(async () => root.render(<SmartPlaylistPanel isOpen onClose={() => undefined} />));
    const click = (name: string) =>
      act(async () =>
        [...container.querySelectorAll("button")]
          .find((item) => item.textContent?.trim() === name)!
          .click()
      );
    const pick = async (name: string, text: string) => {
      const input = container.querySelector<HTMLInputElement>("[type=file]")!;
      const file = new File([text], name);
      file.arrayBuffer = async () => new TextEncoder().encode(text).buffer as ArrayBuffer;
      Object.defineProperty(input, "files", { value: [file], configurable: true });
      await act(async () => void input.dispatchEvent(new Event("change", { bubbles: true })));
    };
    await click("导入导出");
    await pick(
      "夜里.m3u",
      "#EXTM3U\n#EXTINF:1,M83 - Midnight City\na.mp3\n#EXTINF:1,M83 - Wait\nb.mp3"
    );
    expect(container.textContent).toContain("「夜里.m3u」里 2 首，曲库里找到 1 首");
    expect(container.textContent).toContain("没找到的：M83 - Wait");
    await click("加到「接着放」");
    expect(setQueue).toHaveBeenLastCalledWith([songs[1], songs[0]]);

    await pick("照片.jpg", "x");
    expect(container.querySelector("[role=alert]")!.textContent).toContain("里没读到歌");
    expect(container.textContent).not.toContain("曲库里找到");

    await click("没有文件，直接贴内容");
    const box = container.querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(
        box,
        "The xx - Intro"
      );
      box.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await click("找出这些歌");
    expect(container.textContent).toContain("贴的内容里 1 首，曲库里找到 1 首");
    await act(async () => root.unmount());
  });

  it("shows the ways to compare and a live draft preview count in the rule editor", async () => {
    const { SmartPlaylistPanel } = await import("./SmartPlaylistPanel");
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<SmartPlaylistPanel isOpen={true} onClose={() => undefined} />);
    });

    const rulesTab = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent?.trim() === "自己定规则"
    );

    await act(async () => {
      rulesTab?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(container.textContent).toContain("包含");
    expect(container.textContent).toContain("等于");
    expect(container.textContent).toContain("单看这条，曲库里有 2 首符合");
    // 已有规则也显示中文字段与匹配方式，而不是内部键名
    expect(container.textContent).toContain("歌手 包含 M83");

    await act(async () => {
      root.unmount();
    });
  });

  it("puts lists with nothing in them last, without a play word", async () => {
    const { SmartPlaylistPanel } = await import("./SmartPlaylistPanel");
    const container = document.body.appendChild(document.createElement("div"));
    const root = createRoot(container);
    await act(async () => root.render(<SmartPlaylistPanel isOpen onClose={() => undefined} />));
    const text = container.textContent!;
    const rows = container.querySelectorAll("[data-list-row]");
    expect(rows.length).toBeGreaterThan(0);
    if (text.includes("还没有符合的歌")) {
      expect(text.lastIndexOf("放这")).toBeLessThan(text.indexOf("还没有符合的歌"));
    }
    await act(async () => root.unmount());
  });
});
