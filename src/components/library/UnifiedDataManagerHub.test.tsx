/* eslint-disable @typescript-eslint/no-explicit-any */
// 测试桩（React/Store mock、部分状态对象）用宽松类型是刻意的，收紧只会引入与被测逻辑无关的噪音
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { UnifiedDataManagerHub } from "./UnifiedDataManagerHub";
import { usePanelStore } from "@/store/panelStore";
import { useUiShellStore } from "@/store/uiShellStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useDataManagerStore } from "@/store/useDataManagerStore";

vi.mock("framer-motion", () => ({
  useReducedMotion: () => false,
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

vi.mock("./hub/LxMusicSearchTab", () => ({
  LxMusicSearchTab: () => <div data-testid="lx-search-tab">LxMusicSearchTab Mock</div>,
}));
vi.mock("./hub/DataDashboardTab", () => ({
  DataDashboardTab: () => <div data-testid="dashboard-tab">DataDashboardTab Mock</div>,
}));
vi.mock("./hub/CloudAssetsTab", () => ({
  CloudAssetsTab: () => <div data-testid="cloud-tab">CloudAssetsTab Mock</div>,
}));
vi.mock("./hub/OfflineDownloadsTab", () => ({
  OfflineDownloadsTab: () => <div data-testid="downloads-tab">OfflineDownloadsTab Mock</div>,
}));
vi.mock("./hub/PlaylistHubTab", () => ({
  PlaylistHubTab: () => <div data-testid="playlist-tab">PlaylistHubTab Mock</div>,
}));
vi.mock("./hub/HealthStorageTab", () => ({
  HealthStorageTab: () => <div data-testid="health-tab">HealthStorageTab Mock</div>,
}));
vi.mock("./LocalMusicManager", () => ({
  LocalMusicManager: ({ droppedFiles }: { droppedFiles: File[] | null }) => (
    <div data-testid="local-tab">{droppedFiles?.map((file) => file.name)}</div>
  ),
}));

// Mock Canvas 2D
HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue({
  clearRect: vi.fn(),
  beginPath: vi.fn(),
  arc: vi.fn(),
  stroke: vi.fn(),
  fill: vi.fn(),
  moveTo: vi.fn(),
  lineTo: vi.fn(),
  closePath: vi.fn(),
  createLinearGradient: vi.fn().mockReturnValue({ addColorStop: vi.fn() }),
  save: vi.fn(),
  restore: vi.fn(),
  clip: vi.fn(),
  fillRect: vi.fn(),
});

describe("UnifiedDataManagerHub", () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    useUiShellStore.setState({ currentView: "home" });
    usePanelStore.getState().closeAllPanels();
    usePanelStore.getState().openPanel("dataManager");
    useDataManagerStore.setState({ activeHubTab: "songs" });

    usePlaylistStore.setState({
      songs: [
        { id: "song-1", title: "晴天", artist: "周杰伦", duration: 269, source: "netease" },
        { id: "song-2", title: "七里香", artist: "周杰伦", duration: 299, source: "local" },
      ],
    });
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("lists every section plus the shelf and import entries", async () => {
    await act(async () => {
      root.render(<UnifiedDataManagerHub initialTab="songs" />);
    });

    expect(container.textContent).toContain("曲库");
    expect(container.textContent).toContain("导入");
    expect(container.textContent).toContain("歌曲");
    expect(container.textContent).toContain("歌单");
    expect(container.textContent).toContain("云端");
    expect(container.textContent).toContain("存储");
    expect(container.querySelector("h1")?.textContent).toBe("歌曲");

    const shelf = Array.from(container.querySelectorAll("nav button")).find(
      (button) => button.textContent === "唱片架"
    ) as HTMLButtonElement;
    await act(async () => shelf.click());
    expect(usePanelStore.getState().panels.shelf3D).toBe(true);
  });

  it("renders a persisted active tab after store hydration", async () => {
    await act(async () => {
      root.render(<UnifiedDataManagerHub initialTab="songs" />);
    });

    await act(async () => {
      useDataManagerStore.getState().setActiveHubTab("lx_search");
    });

    const searchTab = container.querySelector('[data-testid="lx-search-tab"]');
    expect(searchTab).not.toBeNull();
    const songsWrapper = searchTab?.closest<HTMLElement>("[data-tab]");
    expect(songsWrapper?.hidden).toBe(false);

    const storageButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("存储")
    );
    expect(storageButton).toBeDefined();
    await act(async () => storageButton?.click());
    expect(container.querySelector('[data-testid="lx-search-tab"]')).toBe(searchTab);
    expect(songsWrapper?.hidden).toBe(true);

    const songsButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("歌曲")
    );
    expect(songsButton).toBeDefined();
    await act(async () => songsButton?.click());
    expect(container.querySelector('[data-testid="lx-search-tab"]')).toBe(searchTab);
    expect(songsWrapper?.hidden).toBe(false);
  });

  it("leaves Escape to whatever panel is open on top of the library page", async () => {
    const onClose = vi.fn();
    usePanelStore.getState().closeAllPanels();
    await act(async () => {
      root.render(<UnifiedDataManagerHub isStandalonePage onClose={onClose} />);
    });
    const pressEscape = () =>
      act(async () => {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      });

    await act(async () => usePanelStore.getState().openPanel("shelf3D"));
    await pressEscape();
    expect(onClose).not.toHaveBeenCalled();

    await act(async () => usePanelStore.getState().closeAllPanels());
    const layer = document.body.appendChild(document.createElement("div"));
    layer.dataset.libraryLayer = "";
    await pressEscape();
    expect(onClose).not.toHaveBeenCalled();

    // 播放条上开着倍速时也一样
    delete layer.dataset.libraryLayer;
    layer.dataset.widgetPopover = "";
    await pressEscape();
    expect(onClose).not.toHaveBeenCalled();

    layer.remove();
    await pressEscape();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("imports files dropped anywhere on the page", async () => {
    await act(async () => {
      root.render(<UnifiedDataManagerHub initialTab="songs" />);
    });
    const file = new File(["x"], "a.mp3", { type: "audio/mpeg" });
    const drop = new Event("drop", { bubbles: true, cancelable: true });
    Object.defineProperty(drop, "dataTransfer", { value: { types: ["Files"], files: [file] } });
    await act(async () => {
      container.querySelector("main")?.dispatchEvent(drop);
    });

    expect(drop.defaultPrevented).toBe(true);
    expect(container.querySelector('[data-testid="local-tab"]')?.textContent).toBe("a.mp3");
  });
});
