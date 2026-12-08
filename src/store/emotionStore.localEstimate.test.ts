import { beforeEach, describe, expect, it, vi } from "vitest";
import { BPM_DETECTOR_VERSION } from "@/lib/audio/bpmInfo";
import { EMOTION_LOCAL_ESTIMATE_NOTICE } from "@/lib/emotion/localEmotionEstimator";
import type { Song } from "@/types/song";
import { setEmotionCallbacks, useEmotionStore } from "./emotionStore";

const toastMocks = vi.hoisted(() => ({
  info: vi.fn(),
  warning: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/store/actions/uiActions", () => ({
  toast: toastMocks,
}));

vi.mock("@/services/metadataStorage", () => ({
  saveSongEmotions: vi.fn().mockResolvedValue(undefined),
  loadSongEmotions: vi.fn().mockResolvedValue({}),
}));

vi.mock("@/store/aiStore", () => ({
  noteChatKeyOutcome: vi.fn(),
}));

function makeSong(id: string, title: string, extra: Partial<Song> = {}): Song {
  return {
    id,
    title,
    artist: "Test Artist",
    duration: 200,
    source: "local",
    ...extra,
  };
}

describe("emotionStore local heuristic estimation and AI calibration", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    toastMocks.info.mockClear();
    toastMocks.warning.mockClear();
    useEmotionStore.setState(useEmotionStore.getInitialState(), true);
  });

  it("populates local estimates without AI key and never toasts missing AI error", async () => {
    const songs = [
      makeSong("fast", "阳光狂欢", { genre: "Dance" }),
      makeSong("slow", "雨夜孤独", { genre: "Ballad" }),
    ];

    setEmotionCallbacks({
      getSongs: () => songs,
      getAIConfig: () => ({ isEnabled: false, config: null }),
      getBPMInfo: (id) =>
        id === "fast"
          ? {
              songId: id,
              bpm: 146,
              confidence: 0.9,
              timestamp: 1,
              detector: BPM_DETECTOR_VERSION,
            }
          : {
              songId: id,
              bpm: 66,
              confidence: 0.85,
              timestamp: 1,
              detector: BPM_DETECTOR_VERSION,
            },
      onEmotionSaved: () => undefined,
    });

    useEmotionStore.getState().initializePoints(songs);
    expect(useEmotionStore.getState().points).toHaveLength(2);
    expect(useEmotionStore.getState().points.every((p) => p.source === "local")).toBe(true);

    await useEmotionStore.getState().autoTagBatch(["fast", "slow"]);

    const { emotionMap, points } = useEmotionStore.getState();
    expect(emotionMap.fast?.source).toBe("local");
    expect(emotionMap.slow?.source).toBe("local");
    expect(emotionMap.fast.y).toBeGreaterThan(emotionMap.slow.y);
    expect(points.every((p) => p.isTagged && p.source === "local")).toBe(true);
    expect(toastMocks.warning).not.toHaveBeenCalled();
    expect(toastMocks.info).toHaveBeenCalledWith(EMOTION_LOCAL_ESTIMATE_NOTICE);
  });

  it("overwrites local estimates with AI calibration and marks provenance as ai", async () => {
    const song = makeSong("s1", "雨夜独行");
    setEmotionCallbacks({
      getSongs: () => [song],
      getAIConfig: () => ({
        isEnabled: true,
        config: {
          id: "cfg-1",
          apiKey: "sk-test-key",
          baseUrl: "https://example.invalid/v1",
          model: "test-model",
        },
      }),
      onEmotionSaved: () => undefined,
    });

    useEmotionStore.getState().initializePoints([song]);
    expect(useEmotionStore.getState().points[0]?.source).toBe("local");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers(),
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({ v: -0.72, e: -0.44, d: "深沉雨夜" }),
              },
            },
          ],
        }),
      })
    );

    await useEmotionStore.getState().autoTagSong("s1");

    const { emotionMap, points } = useEmotionStore.getState();
    expect(emotionMap.s1).toMatchObject({
      x: -0.72,
      y: -0.44,
      description: "深沉雨夜",
      source: "ai",
    });
    expect(points.find((p) => p.id === "s1")).toMatchObject({
      x: -0.72,
      y: -0.44,
      source: "ai",
      isTagged: true,
    });
  });
});
