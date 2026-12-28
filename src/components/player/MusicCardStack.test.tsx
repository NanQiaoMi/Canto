/* eslint-disable @typescript-eslint/no-explicit-any */
// 测试桩（React/Store mock、部分状态对象）用宽松类型是刻意的，收紧只会引入与被测逻辑无关的噪音
import { act } from "react";
import type { AnchorHTMLAttributes, ImgHTMLAttributes, ReactNode } from "react";
import { createRoot, Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useQueueStore } from "@/store/queueStore";
import { useUIStore } from "@/store/uiStore";
import { useUiShellStore } from "@/store/uiShellStore";
import { useToastStore } from "@/store/toastStore";
import type { Song } from "@/types/song";
type MockImageProps = ImgHTMLAttributes<HTMLImageElement> & {
  fill?: boolean;
  priority?: boolean;
  unoptimized?: boolean;
};

type MockLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string | { toString(): string };
  children?: ReactNode;
};

vi.mock("next/image", () => ({
  default: ({
    fill: _fill,
    priority: _priority,
    unoptimized: _unoptimized,
    ...props
  }: MockImageProps) => <img {...props} />,
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: MockLinkProps) => (
    <a href={typeof href === "string" ? href : "#"} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("framer-motion", async () => {
  const React = await import("react");
  type MotionProps = {
    children?: React.ReactNode;
    onClick?: React.MouseEventHandler<HTMLElement>;
    className?: string;
    style?: React.CSSProperties;
  } & Record<string, unknown>;

  const MotionDiv = ({
    animate: _animate,
    exit: _exit,
    initial: _initial,
    layoutId: _layoutId,
    transition: _transition,
    whileHover: _whileHover,
    whileTap: _whileTap,
    ...props
  }: MotionProps) => React.createElement("div", props);

  const MotionButton = ({
    animate: _animate,
    exit: _exit,
    initial: _initial,
    transition: _transition,
    whileHover: _whileHover,
    whileTap: _whileTap,
    ...props
  }: MotionProps) => React.createElement("button", props);

  return {
    AnimatePresence: ({ children }: { children: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    motion: {
      button: MotionButton,
      div: MotionDiv,
    },
    useMotionValue: (initial: any) => ({
      get: () => initial,
      set: vi.fn(),
    }),
    useSpring: (value: any) => value,
  };
});

const playlistInitialState = usePlaylistStore.getInitialState();
const audioInitialState = useAudioStore.getInitialState();
const playerInitialState = usePlayerStore.getInitialState();
const queueInitialState = useQueueStore.getInitialState();
const uiInitialState = useUIStore.getInitialState();
const uiShellInitialState = useUiShellStore.getInitialState();
const toastInitialState = useToastStore.getState();

function demoSong(): Song {
  return {
    id: "demo-empty",
    title: "Import Your Music",
    artist: "MIMI Demo",
    album: "Getting Started",
    cover: "/default-cover.svg",
    audioUrl: "",
    duration: 180,
    source: "demo",
  };
}

describe("MusicCardStack", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    usePlaylistStore.setState(playlistInitialState, true);
    useAudioStore.setState(audioInitialState, true);
    usePlayerStore.setState(playerInitialState, true);
    useQueueStore.setState(queueInitialState, true);
    useUIStore.setState(uiInitialState, true);
    useUiShellStore.setState(uiShellInitialState, true);
    useToastStore.setState(toastInitialState, true);
    usePlaylistStore.setState({ songs: [demoSong()], filteredSongs: [demoSong()] });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it("keeps empty demo tracks out of playback and queue when clicked", async () => {
    const { MusicCardStack } = await import("./MusicCardStack");

    await act(async () => {
      root.render(<MusicCardStack />);
    });

    const title = Array.from(container.querySelectorAll("h3")).find((node) =>
      node.textContent?.includes("Import Your Music")
    );

    await act(async () => {
      title?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(useUIStore.getState().currentView).toBe("home");
    expect(useAudioStore.getState().currentSong).toBeNull();
    expect(usePlayerStore.getState().currentSong).toBeNull();
    expect(useAudioStore.getState().isPlaying).toBe(false);
    expect(useQueueStore.getState().queue).toEqual([]);
    expect(useToastStore.getState().toasts.at(-1)).toMatchObject({
      type: "warning",
      message: "这首示例歌曲没有音频文件，请先到数据管理页导入本地音乐。",
    });
  });

  it("renders sleeve, disc label, and masked floor reflection through CoverImage with static stage light", async () => {
    const { MusicCardStack } = await import("./MusicCardStack");

    await act(async () => {
      root.render(<MusicCardStack />);
    });

    const covers = Array.from(container.querySelectorAll("img"));
    expect(covers).toHaveLength(3);
    covers.forEach((img) => expect(img.getAttribute("decoding")).toBe("async"));
    expect(covers.filter((img) => img.getAttribute("loading") === "eager")).toHaveLength(1);
    expect(covers.filter((img) => img.getAttribute("loading") === "lazy")).toHaveLength(2);

    const reflection = container.querySelector('[data-testid="active-album-reflection"]');
    expect(reflection).not.toBeNull();
    expect(reflection?.className).toContain("opacity-25");
    expect(reflection?.className).toContain("pointer-events-none");
    expect(reflection?.querySelector('img[alt="reflection"]')).not.toBeNull();

    const groundLight = container.querySelector('[data-testid="stage-ground-light"]');
    expect(groundLight).not.toBeNull();
    expect(groundLight?.className).not.toContain("animate-caustic-shimmer");
  });

  it("plays playable track on card click", async () => {
    const playableSong: Song = {
      id: "song-real-1",
      title: "Real Song 1",
      artist: "Top Artist",
      album: "Great Album",
      cover: "https://example.com/cover1.jpg",
      audioUrl: "https://example.com/audio1.mp3",
      duration: 210,
      source: "netease",
    };

    usePlaylistStore.setState({
      songs: [playableSong],
      filteredSongs: [playableSong],
    });

    const { MusicCardStack } = await import("./MusicCardStack");

    await act(async () => {
      root.render(<MusicCardStack />);
    });

    const title = Array.from(container.querySelectorAll("h3")).find((node) =>
      node.textContent?.includes("Real Song 1")
    );
    expect(title).toBeDefined();

    await act(async () => {
      title?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(useAudioStore.getState().currentSong?.id).toBe("song-real-1");
  });

  it("renders matte-graphite SVG vinyl grooves and spins only while actively playing", async () => {
    const playableSong: Song = {
      id: "song-vinyl-1",
      title: "Midnight Groove",
      artist: "Studio Band",
      album: "Mono LP",
      cover: "https://example.com/vinyl.jpg",
      audioUrl: "https://example.com/vinyl.mp3",
      duration: 240,
      source: "local",
    };

    usePlaylistStore.setState({
      songs: [playableSong],
      filteredSongs: [playableSong],
    });
    usePlayerStore.setState({ currentSong: playableSong });

    const { MusicCardStack } = await import("./MusicCardStack");

    await act(async () => {
      root.render(<MusicCardStack />);
    });

    const disc = container.querySelector('[data-testid="home-vinyl-disc"]');
    const rotor = container.querySelector('[data-testid="home-vinyl-rotor"]');
    const sheen = container.querySelector('[data-testid="home-vinyl-sheen"]');
    expect(disc).not.toBeNull();
    expect(rotor).not.toBeNull();
    expect(sheen).not.toBeNull();
    expect(disc?.className).toContain("shadow-stage");
    expect(disc?.querySelectorAll("svg circle").length).toBeGreaterThan(20);
    expect(sheen?.querySelectorAll("linearGradient")).toHaveLength(2);
    expect(rotor?.className).not.toContain("vinyl-rotating-active");
    const playControl = () =>
      container.querySelector('[data-testid="active-album-play-control"]')?.className.split(/\s+/);
    // 暂停时播放键常驻，播放中淡出
    expect(playControl()).toContain("opacity-100");

    await act(async () => {
      useAudioStore.setState({ currentSong: playableSong, isPlaying: true });
    });

    expect(container.querySelector('[data-testid="home-vinyl-rotor"]')?.className).toContain(
      "vinyl-rotating-active"
    );
    expect(playControl()).toContain("opacity-0");
    expect(playControl()).not.toContain("opacity-100");
  });

  it("keeps the album jacket unobstructed and places title, artist, and details action below it", async () => {
    const song: Song = {
      id: "song-editorial-1",
      title: "Pure Cover Art",
      artist: "Editorial Artist",
      album: "Gallery Edition",
      cover: "https://example.com/art.jpg",
      audioUrl: "https://example.com/art.mp3",
      duration: 200,
      source: "local",
    };

    usePlaylistStore.setState({
      songs: [song],
      filteredSongs: [song],
    });

    const { MusicCardStack } = await import("./MusicCardStack");

    await act(async () => {
      root.render(<MusicCardStack />);
    });

    const jacket = container.querySelector('[data-testid="active-album-jacket"]');
    const caption = container.querySelector('[data-testid="active-album-caption"]');
    expect(jacket).not.toBeNull();
    expect(caption).not.toBeNull();

    // Jacket uses crisp LP corner radius, stage elevation, and has no title/details text overlaid on top
    expect(jacket?.className).toContain("rounded-card");
    expect(jacket?.className).toContain("shadow-stage");
    expect(jacket?.className).toContain("border-line-strong");
    expect(jacket?.querySelector("h3")).toBeNull();
    expect(jacket?.textContent?.trim()).toBe("");

    // Caption holds song title, artist, and details button
    expect(caption?.querySelector("h3")?.textContent).toBe("Pure Cover Art");
    expect(caption?.textContent).toContain("Editorial Artist");

    const findDetails = () =>
      Array.from(caption?.querySelectorAll("button") ?? []).find((btn) =>
        btn.textContent?.includes("详情")
      );
    // 没播放、或卡片不是当前歌曲时不给入口
    expect(findDetails()).toBeUndefined();
    await act(async () => usePlayerStore.setState({ currentSong: { ...song, id: "other" } }));
    expect(findDetails()).toBeUndefined();

    await act(async () => usePlayerStore.setState({ currentSong: song }));
    const detailsBtn = findDetails();
    expect(detailsBtn).toBeDefined();

    await act(async () => {
      detailsBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(useUiShellStore.getState().currentView).toBe("player");
  });

  it("navigates between tracks with keyboard arrows and updates the caption", async () => {
    const tracks: Song[] = [
      {
        id: "track-a",
        title: "First Track",
        artist: "Artist A",
        album: "Album A",
        cover: "https://example.com/a.jpg",
        audioUrl: "https://example.com/a.mp3",
        duration: 180,
        source: "local",
      },
      {
        id: "track-b",
        title: "Second Track",
        artist: "Artist B",
        album: "Album B",
        cover: "https://example.com/b.jpg",
        audioUrl: "https://example.com/b.mp3",
        duration: 190,
        source: "local",
      },
      {
        id: "track-c",
        title: "Third Track",
        artist: "Artist C",
        album: "Album C",
        cover: "https://example.com/c.jpg",
        audioUrl: "https://example.com/c.mp3",
        duration: 200,
        source: "local",
      },
    ];

    usePlaylistStore.setState({ songs: tracks, filteredSongs: tracks });

    const { MusicCardStack } = await import("./MusicCardStack");

    await act(async () => {
      root.render(<MusicCardStack />);
    });

    expect(container.querySelector('[data-testid="active-album-caption"] h3')?.textContent).toBe(
      "First Track"
    );

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    });

    expect(container.querySelector('[data-testid="active-album-caption"] h3')?.textContent).toBe(
      "Second Track"
    );

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft" }));
    });

    expect(container.querySelector('[data-testid="active-album-caption"] h3')?.textContent).toBe(
      "First Track"
    );
  });
});
