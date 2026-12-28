import React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GlobalClientComponents } from "./GlobalClientComponents";

const mocks = vi.hoisted(() => ({
  pathname: "/",
  currentView: "home" as "home" | "player" | "lyrics" | "visualization" | "emotion",
  useAudioPlayer: vi.fn(),
  audioPlayerMounts: 0,
  audioPlayerUnmounts: 0,
  useMediaSession: vi.fn(),
  useElectron: vi.fn(),
  bootstrapApp: vi.fn(),
  startupOrder: [] as string[],
}));

vi.mock("next/navigation", () => ({
  usePathname: () => mocks.pathname,
}));

vi.mock("@/store/uiShellStore", () => ({
  useUiShellStore: (selector: (state: { currentView: string }) => unknown) =>
    selector({ currentView: mocks.currentView }),
}));

vi.mock("next/dynamic", () => ({
  default: (loader: () => Promise<React.ComponentType>) => {
    return function TestDynamicComponent() {
      const [LoadedComponent, setLoadedComponent] = React.useState<React.ComponentType | null>(
        null
      );
      React.useEffect(() => {
        let active = true;
        loader().then((component) => {
          if (active) setLoadedComponent(() => component);
        });
        return () => {
          active = false;
        };
      }, []);
      return LoadedComponent ? React.createElement(LoadedComponent) : null;
    };
  },
}));

vi.mock("@/hooks/useAudioPlayer", () => ({
  useAudioPlayer: () => {
    mocks.useAudioPlayer();
    React.useEffect(() => {
      mocks.audioPlayerMounts += 1;
      mocks.startupOrder.push("audio-player-effect");
      return () => {
        mocks.audioPlayerUnmounts += 1;
      };
    }, []);
  },
}));
vi.mock("@/hooks/useDynamicTheme", () => ({ useDynamicTheme: vi.fn() }));
vi.mock("@/hooks/useCoverInk", () => ({ useCoverInk: vi.fn() }));
vi.mock("@/hooks/useMediaSession", () => ({ useMediaSession: mocks.useMediaSession }));
vi.mock("@/hooks/useElectron", () => ({ useElectron: mocks.useElectron }));
vi.mock("@/lib/bootstrap", () => ({ bootstrapApp: mocks.bootstrapApp }));
vi.mock("@/lib/bootstrapStores", () => ({
  hydrateStores: async () => {
    mocks.startupOrder.push("hydrate");
  },
}));
vi.mock("@/lib/storage/safeStorage", () => ({ compactExistingStorage: vi.fn() }));
vi.mock("@/components/shared/AchievementToast", () => ({
  AchievementToastContainer: () => null,
}));
vi.mock("@/components/interaction/GestureController", () => ({ GestureController: () => null }));
vi.mock("@/components/interaction/GestureFeedback", () => ({ GestureFeedback: () => null }));
vi.mock("@/components/widgets/AILinerNotes", () => ({
  AILinerNotes: () => <div data-testid="ai-liner-notes" />,
}));
vi.mock("@/components/layout/TopEdgeSearchTrigger", () => ({ TopEdgeSearchTrigger: () => null }));
vi.mock("@/components/sources/SourceManagementModal", () => ({
  SourceManagementModal: () => null,
}));
vi.mock("@/components/shared/GlassToast", () => ({ GlassToastContainer: () => null }));

describe("GlobalClientComponents player routing", () => {
  let container: HTMLDivElement;
  let root: Root | undefined;

  beforeEach(() => {
    mocks.pathname = "/";
    mocks.currentView = "home";
    mocks.startupOrder.length = 0;
    mocks.audioPlayerMounts = 0;
    mocks.audioPlayerUnmounts = 0;
    mocks.useAudioPlayer.mockClear();
    mocks.useMediaSession.mockClear();
    mocks.useElectron.mockClear();
    mocks.bootstrapApp.mockReset().mockResolvedValue(true);
    container = document.createElement("div");
    document.body.appendChild(container);
  });

  afterEach(async () => {
    await act(async () => root?.unmount());
    container.remove();
  });

  const renderRoot = async () => {
    root = createRoot(container);
    await act(async () => root?.render(<GlobalClientComponents />));
    await act(async () => Promise.resolve());
  };

  it.each(["/", "/data-manager", "/data-manager/search"])(
    "keeps one audio owner and the shared services on %s",
    async (pathname) => {
      mocks.pathname = pathname;
      await renderRoot();
      expect(mocks.useAudioPlayer).toHaveBeenCalledTimes(1);
      expect(mocks.useMediaSession).toHaveBeenCalledTimes(1);
      expect(mocks.useElectron).toHaveBeenCalledTimes(1);
      expect(mocks.bootstrapApp).toHaveBeenCalledTimes(1);
      expect(mocks.audioPlayerMounts).toBe(1);
      expect(mocks.audioPlayerUnmounts).toBe(0);
    }
  );

  it("hides the note in the visualizer without touching the audio owner", async () => {
    mocks.currentView = "visualization";
    await renderRoot();
    expect(container.querySelector('[data-testid="ai-liner-notes"]')).toBeNull();

    mocks.currentView = "home";
    await act(async () => root?.render(<GlobalClientComponents />));
    expect(container.querySelector('[data-testid="ai-liner-notes"]')).not.toBeNull();
    expect(mocks.audioPlayerMounts).toBe(1);
    expect(mocks.audioPlayerUnmounts).toBe(0);
  });

  // 直接打开 /data-manager 时，播放器 effect 若先写默认值，会清掉上次的歌曲和音量。
  it("hydrates persisted stores before any audio player effect can write defaults", async () => {
    mocks.pathname = "/data-manager";
    await renderRoot();
    expect(mocks.startupOrder).toEqual(["hydrate", "audio-player-effect"]);
  });

  it("keeps the same audio owner when moving between the library and the home page", async () => {
    mocks.pathname = "/data-manager";
    await renderRoot();
    mocks.pathname = "/";
    await act(async () => root?.render(<GlobalClientComponents />));
    await act(async () => Promise.resolve());
    expect(mocks.bootstrapApp).toHaveBeenCalledTimes(1);
    expect(mocks.audioPlayerMounts).toBe(1);
    expect(mocks.audioPlayerUnmounts).toBe(0);
  });
});
