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

const audio = vi.hoisted(() => ({
  seekTo: vi.fn(),
  nextSong: vi.fn(),
  prevSong: vi.fn(),
  togglePlaybackIntent: vi.fn(),
}));
vi.mock("@/store/audioStore", () => ({
  useAudioStore: (selector: (s: typeof audio) => unknown) => selector(audio),
}));
vi.mock("@/lib/audio/AudioEngine", () => ({
  AudioEngine: { getInstance: () => ({ resume: () => Promise.resolve() }) },
}));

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

vi.mock("@/hooks/useCoverBrightness", () => ({ useCoverBrightness: () => 0.5 }));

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

  it("Esc 先收设置再退出，且不传给全局快捷键", () => {
    const onClose = vi.fn();
    const globalShortcut = vi.fn();
    window.addEventListener("keydown", globalShortcut);
    const pressEscape = () =>
      act(() => {
        document.body.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
        );
      });
    mount(<FullscreenLyrics isOpen={true} onClose={onClose} />);
    click(container.querySelector("[data-settings-button]")!);

    pressEscape();
    expect(container.querySelector('[data-testid="lyric-settings-panel"]')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();

    pressEscape();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(globalShortcut).not.toHaveBeenCalled();
    window.removeEventListener("keydown", globalShortcut);
  });

  it("点某一句跳转到那句，不退出", () => {
    const onClose = vi.fn();
    const lyrics = "[00:01.00]一\n[00:05.50]二\n[00:10.00]三\n[00:15.00]四";
    audio.seekTo.mockClear();
    mount(<FullscreenLyrics isOpen={true} onClose={onClose} lyrics={lyrics} />);

    click(container.querySelectorAll("[data-lyric-line] p")[1]);
    // 双击的第二下可能落在滚动后的空白处，不能当成退出
    click(container.querySelector(".cursor-pointer")!);

    expect(audio.seekTo).toHaveBeenCalledWith(5.5);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("无歌词时展示克制的空态与底部歌曲信息", () => {
    mount(<FullscreenLyrics isOpen={true} onClose={() => {}} lyrics="" />);

    expect(container.textContent).toContain("暂无歌词");
    expect(container.textContent).toContain("点击任意位置退出");
    expect(container.textContent).toContain("晴天");
    expect(container.textContent).toContain("周杰伦");
    expectRestrainedClasses();
  });

  it("纯音乐 / 短歌词展示液态玻璃音符容器与柔光中性白下划线", () => {
    const shortLyrics = "[00:00.00]纯音乐，请欣赏";
    mount(<FullscreenLyrics isOpen={true} onClose={() => {}} lyrics={shortLyrics} />);

    expect(container.textContent).toContain("纯音乐，请欣赏");
    const iconBox = container.querySelector("[data-instrumental-icon]");
    expect(iconBox).not.toBeNull();
    expect(iconBox?.className).toContain("bg-surface-float");
    expect(iconBox?.className).toContain("backdrop-blur-glass");
    expect(iconBox?.className).toContain("border-line-strong");
    expect(iconBox?.className).toContain("shadow-float");

    const underline = container.querySelector("[data-instrumental-underline]");
    expect(underline).not.toBeNull();
    expect(underline?.className).toContain("bg-gradient-to-r");
    expect(underline?.className).toContain("via-white/90");
    expect(underline?.className).toContain("shadow-glow");
    expectRestrainedClasses();
  });

  it("同步歌词按距离应用光学景深模糊，并在 reduced-motion 下关闭模糊", () => {
    const syncedLyrics = [
      "[00:00.00]第一行",
      "[00:05.00]第二行",
      "[00:10.00]第三行（当前）",
      "[00:15.00]第四行",
      "[00:20.00]第五行",
      "[00:25.00]第六行",
      "[00:30.00]第七行（远距）",
    ].join("\n");

    mount(<FullscreenLyrics isOpen={true} onClose={() => {}} lyrics={syncedLyrics} />);

    const lines = Array.from(container.querySelectorAll("[data-lyric-line]"));
    expect(lines).toHaveLength(7);
    // currentTime = 12 => idx 2 是当前行
    expect(lines[2].getAttribute("data-active")).toBe("true");
    expect(lines[2].getAttribute("data-blur")).toBe("blur(0px)");
    expect(lines[1].getAttribute("data-blur")).toBe("blur(0.2px)");
    expect(lines[0].getAttribute("data-blur")).toBe("blur(0.4px)");
    expect(lines[5].getAttribute("data-blur")).toBe("blur(0.6px)");
    expect(lines[6].getAttribute("data-blur")).toBe("blur(0.8px)");

    // 模拟 prefers-reduced-motion: reduce
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    try {
      mount(<FullscreenLyrics isOpen={true} onClose={() => {}} lyrics={syncedLyrics} />);
      const reducedLines = Array.from(container.querySelectorAll("[data-lyric-line]"));
      for (const line of reducedLines) {
        expect(line.getAttribute("data-blur")).toBe("blur(0px)");
      }
    } finally {
      window.matchMedia = originalMatchMedia;
    }

    expectRestrainedClasses();
  });

  it("当前行带对比阴影，并跟随设置里的发光参数", () => {
    const syncedLyrics = [
      "[00:00.00]第一行",
      "[00:05.00]第二行",
      "[00:10.00]当前发光行",
      "[00:15.00]第四行",
    ].join("\n");

    // 默认柔和暗+亮对比阴影
    useLyricSettingsStore.getState().setTextShadow(false);
    mount(<FullscreenLyrics isOpen={true} onClose={() => {}} lyrics={syncedLyrics} />);

    const activeLineParagraph = container.querySelector('[data-lyric-line][data-active="true"] p');
    expect(activeLineParagraph).not.toBeNull();
    expect((activeLineParagraph as HTMLElement).style.textShadow).toContain("rgba(0,0,0,0.72)");
    expect((activeLineParagraph as HTMLElement).style.textShadow).toContain(
      "rgba(255,255,255,0.22)"
    );

    // 开启自定义 textShadow 时使用 store 参数
    act(() => {
      useLyricSettingsStore.getState().setTextShadow(true);
      useLyricSettingsStore.getState().setTextShadowBlur(18);
      useLyricSettingsStore.getState().setTextShadowColor("rgba(255,255,255,0.4)");
    });
    const customShadowParagraph = container.querySelector(
      '[data-lyric-line][data-active="true"] p'
    );
    expect((customShadowParagraph as HTMLElement).style.textShadow).toContain("18px");

    expect(container.querySelector("[data-backdrop-vignette]")).not.toBeNull();
    expectRestrainedClasses();
  });

  it("底栏可以切歌、暂停，有译文时给开关", () => {
    const button = (label: string) =>
      container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
    const plain = "[00:01.00]One\n[00:02.00]Two\n[00:03.00]Three\n[00:04.00]Four";
    mount(<FullscreenLyrics isOpen={true} onClose={() => {}} lyrics={plain} />);
    click(button("上一首")!);
    click(button("暂停")!);
    click(button("下一首")!);
    expect(audio.prevSong).toHaveBeenCalledTimes(1);
    expect(audio.togglePlaybackIntent).toHaveBeenCalledTimes(1);
    expect(audio.nextSong).toHaveBeenCalledTimes(1);
    expect(button("显示译文")).toBeNull();

    mount(
      <FullscreenLyrics
        isOpen={true}
        onClose={() => {}}
        lyrics={plain}
        translationLyrics="[00:01.00]一"
      />
    );
    expect(container.textContent).not.toContain("一");
    click(button("显示译文")!);
    expect(container.textContent).toContain("一");
    expectRestrainedClasses();
  });

  it("播放中几秒不动就收起控件，动一下再出现", () => {
    vi.useFakeTimers();
    try {
      mount(<FullscreenLyrics isOpen={true} onClose={() => {}} />);
      const closeButton = container.querySelector("[data-close-button]")!;
      act(() => vi.advanceTimersByTime(3100));
      expect(closeButton.className).toContain("opacity-0");
      act(() => {
        window.dispatchEvent(new Event("pointermove"));
      });
      expect(closeButton.className).toContain("opacity-100");
    } finally {
      vi.useRealTimers();
    }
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
