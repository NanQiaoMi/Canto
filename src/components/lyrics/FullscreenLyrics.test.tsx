import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FullscreenLyrics } from "./FullscreenLyrics";
import { useLyricSettingsStore } from "@/store/lyricSettingsStore";

const mockPlayerState = {
  currentSong: {
    id: "song-1",
    title: "晴天",
    artist: "周杰伦",
    cover: "https://example.com/cover.jpg",
    lyrics: "",
    translationLyrics: "",
    transliterationLyrics: "",
  },
};

const mockClockState = {
  currentTime: 12,
  duration: 240,
  isPlaying: true,
};

vi.mock("@/store/playerStore", () => ({
  usePlayerStore: (selector: (s: typeof mockPlayerState) => unknown) => selector(mockPlayerState),
}));

vi.mock("@/hooks/usePlaybackClock", () => ({
  usePlaybackClock: (selector: (s: typeof mockClockState) => unknown) => selector(mockClockState),
}));

vi.mock("@/hooks/useAlbumTheme", () => ({
  useAlbumTheme: () => ({
    themeColors: {
      primary: "#1a1a2e",
      secondary: "#16213e",
      accent: "#0f3460",
    },
  }),
}));

vi.mock("./LyricSettingsPanel", () => ({
  LyricSettingsPanel: ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) =>
    isOpen ? (
      <div data-testid="lyric-settings-panel">
        <button type="button" onClick={onClose}>
          关闭设置
        </button>
      </div>
    ) : null,
}));

const FORBIDDEN_CLASSES = [
  /shadow-\[/,
  /text-\[(?:[0-9]|1[01])(?:\.\d+)?px\]/,
  /\b(?:purple|pink|cyan|indigo|violet|fuchsia)-\d{2,3}\b/,
  /\banimate-bounce\b/,
];

let container: HTMLDivElement;
let root: Root;

class MockResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  (globalThis as { ResizeObserver?: typeof ResizeObserver }).ResizeObserver =
    MockResizeObserver as unknown as typeof ResizeObserver;
  useLyricSettingsStore.getState().resetSettings();
  mockClockState.currentTime = 12;
  mockClockState.duration = 240;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

function mount(node: React.ReactNode) {
  act(() => root.render(node));
}

function click(el: Element) {
  act(() => el.dispatchEvent(new MouseEvent("click", { bubbles: true })));
}

function expectRestrainedClasses() {
  const allClasses = Array.from(container.querySelectorAll("*"))
    .map((el) => el.getAttribute("class") ?? "")
    .join(" ");
  for (const pattern of FORBIDDEN_CLASSES) {
    expect(allClasses).not.toMatch(pattern);
  }
}

describe("FullscreenLyrics", () => {
  it("关闭状态时不渲染内容", () => {
    mount(<FullscreenLyrics isOpen={false} onClose={() => {}} />);
    expect(container.innerHTML).toBe("");
  });

  it("支持右上角关闭按钮、ESC 键与歌词区域点击退出", () => {
    const onClose = vi.fn();
    mount(<FullscreenLyrics isOpen={true} onClose={onClose} />);

    // 右上角显式关闭按钮
    const closeBtn = container.querySelector('button[aria-label="退出全屏歌词"]');
    expect(closeBtn).not.toBeNull();
    click(closeBtn!);
    expect(onClose).toHaveBeenCalledTimes(1);

    // ESC 键退出
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(onClose).toHaveBeenCalledTimes(2);

    // 歌词区域点击退出
    const lyricsArea = container.querySelector(".cursor-pointer");
    expect(lyricsArea).not.toBeNull();
    click(lyricsArea!);
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("点击左上角设置按钮打开设置面板且不触发退出", () => {
    const onClose = vi.fn();
    mount(<FullscreenLyrics isOpen={true} onClose={onClose} />);

    const settingsBtn = container.querySelector('button[aria-label="歌词设置"]');
    expect(settingsBtn).not.toBeNull();
    click(settingsBtn!);

    expect(onClose).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="lyric-settings-panel"]')).not.toBeNull();

    const closeSettingsBtn = container.querySelector(
      '[data-testid="lyric-settings-panel"] button'
    )!;
    click(closeSettingsBtn);
    expect(container.querySelector('[data-testid="lyric-settings-panel"]')).toBeNull();
  });

  it("无歌词时展示克制的空态与底部歌曲信息", () => {
    mount(<FullscreenLyrics isOpen={true} onClose={() => {}} lyrics="" />);

    expect(container.textContent).toContain("暂无歌词");
    expect(container.textContent).toContain("点击任意位置退出");
    expect(container.textContent).toContain("晴天");
    expect(container.textContent).toContain("周杰伦");
    expectRestrainedClasses();
  });

  it("纯音乐 / 短歌词展示 2px 中性白下划线且无发光渐变", () => {
    const shortLyrics = "[00:00.00]纯音乐，请欣赏";
    mount(<FullscreenLyrics isOpen={true} onClose={() => {}} lyrics={shortLyrics} />);

    expect(container.textContent).toContain("纯音乐，请欣赏");
    const underline = container.querySelector(".h-0\\.5.bg-fg");
    expect(underline).not.toBeNull();
    expect(container.innerHTML).not.toContain("bg-gradient-to-r");
    expectRestrainedClasses();
  });

  it("同步多行歌词支持双语翻译与音译展示", () => {
    useLyricSettingsStore.getState().setShowTranslation(true);
    useLyricSettingsStore.getState().setShowTransliteration(true);

    const syncedLyrics = [
      "[00:00.00]第一行原文",
      "[00:05.00]第二行原文",
      "[00:10.00]第三行原文",
      "[00:15.00]第四行原文",
    ].join("\n");
    const translation = [
      "[00:00.00]First line translation",
      "[00:10.00]Third line translation",
    ].join("\n");
    const transliteration = "[00:10.00]di san hang";

    mount(
      <FullscreenLyrics
        isOpen={true}
        onClose={() => {}}
        lyrics={syncedLyrics}
        translationLyrics={translation}
        transliterationLyrics={transliteration}
      />
    );

    expect(container.textContent).toContain("第一行原文");
    expect(container.textContent).toContain("第三行原文");
    expect(container.textContent).toContain("Third line translation");
    expect(container.textContent).toContain("di san hang");
    expectRestrainedClasses();
  });
});
