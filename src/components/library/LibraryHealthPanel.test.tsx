import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { HealthReport } from "@/store/libraryHealthStore";
import type { Song } from "@/types/song";

const playlistState = vi.hoisted(() => ({
  songs: [] as Song[],
}));

const healthStoreState = vi.hoisted(() => ({
  state: {
    lastScan: null as number | null,
    isScanning: false,
    scanProgress: 0,
    healthReport: null as HealthReport | null,
    ignoredIssueIds: [] as string[],
    autoScan: true,
    scanInterval: 7,
    setHealthReport: vi.fn(),
    setAutoScan: vi.fn(),
    setScanning: vi.fn(),
    setScanProgress: vi.fn(),
    ignoreIssue: vi.fn(),
    clearIssues: vi.fn(),
    exportHealthReport: vi.fn(),
  },
}));

vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  motion: {
    div: "div",
  },
}));

vi.mock("@/store/playlistStore", () => ({
  usePlaylistStore: (selector: (state: { songs: typeof playlistState.songs }) => unknown) =>
    selector({ songs: playlistState.songs }),
}));

vi.mock("@/store/libraryHealthStore", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/store/libraryHealthStore")>();

  return {
    ...actual,
    useLibraryHealthStore: (selector?: (state: typeof healthStoreState.state) => unknown) =>
      selector ? selector(healthStoreState.state) : healthStoreState.state,
  };
});

function createSong(overrides: Partial<Song> = {}): Song {
  return {
    id: "song-1",
    title: "Song",
    artist: "Artist",
    duration: 180,
    source: "local",
    audioUrl: "stored://song-1",
    cover: "/cover.png",
    lyrics: "[00:01.00]Line",
    ...overrides,
  };
}

describe("LibraryHealthPanel", () => {
  beforeEach(async () => {
    playlistState.songs = [];
    healthStoreState.state = {
      ...healthStoreState.state,
      lastScan: null,
      isScanning: false,
      scanProgress: 0,
      healthReport: null,
      ignoredIssueIds: [],
      autoScan: true,
      scanInterval: 7,
    };
  });

  it("renders an immediate status banner for an empty library", async () => {
    const { LibraryHealthPanel } = await import("./LibraryHealthPanel");

    const html = renderToStaticMarkup(
      <LibraryHealthPanel isOpen={true} onClose={() => undefined} />
    );

    expect(html).toContain("曲库还是空的");
    expect(html).toContain("先导入音乐");
    expect(html).not.toContain("开始检查");
  });

  it("renders an immediate healthy status after a clean scan", async () => {
    const { generateHealthReport } = await import("@/store/libraryHealthStore");
    playlistState.songs = [createSong()];
    healthStoreState.state.healthReport = generateHealthReport(playlistState.songs);
    const { LibraryHealthPanel } = await import("./LibraryHealthPanel");

    const html = renderToStaticMarkup(
      <LibraryHealthPanel isOpen={true} onClose={() => undefined} />
    );

    expect(html).toContain("没有问题");
    expect(html).toContain("1 首歌里，1 首没问题");
    expect(html).toContain("再查一次");
  });

  it("renders an immediate attention-needed status when issues are present", async () => {
    const { generateHealthReport } = await import("@/store/libraryHealthStore");
    playlistState.songs = [createSong({ audioUrl: "" })];
    healthStoreState.state.healthReport = generateHealthReport(playlistState.songs);
    const { LibraryHealthPanel } = await import("./LibraryHealthPanel");

    const html = renderToStaticMarkup(
      <LibraryHealthPanel isOpen={true} onClose={() => undefined} />
    );

    expect(html).toContain("有些歌要处理");
    expect(html).toContain("找不到文件，1 首");
    expect(html).toContain("1 首歌放不出来");
  });
});
