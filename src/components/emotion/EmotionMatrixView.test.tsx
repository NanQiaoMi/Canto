import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMOTION_LOCAL_ESTIMATE_NOTICE } from "@/lib/emotion/localEmotionEstimator";
import { useAIStore } from "@/store/aiStore";
import { useCrossfadeStore } from "@/store/crossfadeStore";
import { useEmotionStore } from "@/store/emotionStore";
import { usePlaylistStore } from "@/store/playlistStore";
import type { Song } from "@/types/song";
import EmotionMatrixView from "./EmotionMatrixView";

vi.mock("./EmotionVisualizer", () => ({
  default: () => <div data-testid="emotion-visualizer-mock" />,
}));

vi.mock("@/services/metadataStorage", () => ({
  saveSongEmotions: vi.fn().mockResolvedValue(undefined),
  loadSongEmotions: vi.fn().mockResolvedValue({}),
}));

const sampleSongs: Song[] = [
  {
    id: "song-up",
    title: "阳光派对",
    artist: "Band A",
    duration: 195,
    source: "local",
    genre: "Pop",
  },
  {
    id: "song-calm",
    title: "深夜钢琴",
    artist: "Pianist B",
    duration: 240,
    source: "local",
    genre: "Piano",
  },
];

describe("EmotionMatrixView", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    useEmotionStore.setState(useEmotionStore.getInitialState(), true);
    useAIStore.setState(useAIStore.getInitialState(), true);
    useCrossfadeStore.setState(useCrossfadeStore.getInitialState(), true);
    usePlaylistStore.setState({ songs: sampleSongs });

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("populates local heuristic points and displays honest local-estimate notice without AI key", async () => {
    await act(async () => {
      root.render(<EmotionMatrixView isOpen onClose={() => undefined} />);
    });

    const notice = container.querySelector('[data-testid="emotion-status-notice"]');
    expect(notice?.textContent).toBe(EMOTION_LOCAL_ESTIMATE_NOTICE);
    expect(container.querySelector('[data-testid="emotion-visualizer-mock"]')).not.toBeNull();

    const { points } = useEmotionStore.getState();
    expect(points).toHaveLength(2);
    expect(points.every((p) => p.source === "local" && p.isTagged)).toBe(true);
  });

  it("calibrates coordinates to ai provenance when AI key is configured", async () => {
    useAIStore.setState({
      isEnabled: true,
      activeConfigId: "ai-1",
      configs: [
        {
          id: "ai-1",
          name: "Test AI",
          providerId: "openai",
          apiKey: "sk-configured",
          baseUrl: "https://example.invalid/v1",
          model: "gpt-test",
          status: "idle",
        },
      ],
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers(),
        json: async () => ({
          choices: [{ message: { content: '{"v": 0.65, "e": 0.48, "d": "明亮轻快"}' } }],
        }),
      })
    );

    await act(async () => {
      root.render(<EmotionMatrixView isOpen onClose={() => undefined} />);
    });

    const calibrateBtn = Array.from(container.querySelectorAll("button")).find(
      (btn) => btn.textContent?.trim() === "AI 校准"
    );
    expect(calibrateBtn).toBeDefined();

    await act(async () => {
      calibrateBtn?.click();
      await Promise.resolve();
    });

    const { points } = useEmotionStore.getState();
    expect(points.every((p) => p.source === "ai")).toBe(true);
    const notice = container.querySelector('[data-testid="emotion-status-notice"]');
    expect(notice?.textContent).toContain("已使用 AI 校准全部 2 首曲目");
  });

  it("shows honest empty state when library has no songs", async () => {
    usePlaylistStore.setState({ songs: [] });

    await act(async () => {
      root.render(<EmotionMatrixView isOpen onClose={() => undefined} />);
    });

    expect(container.textContent).toContain("暂无可展示的曲目坐标");
    expect(container.querySelector('[data-testid="emotion-visualizer-mock"]')).toBeNull();
  });
});
