import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BPM_DETECTOR_VERSION } from "@/lib/audio/bpmInfo";

const mocks = vi.hoisted(() => ({
  detectBPMFromBlob: vi.fn(),
}));

vi.mock("@/lib/audio/bpmDetector", () => ({
  detectBPMFromBlob: mocks.detectBPMFromBlob,
}));

describe("crossfadeStore BPM detection & persistence", () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.detectBPMFromBlob.mockReset();
    vi.resetModules();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("writes detector version on new analysis while preserving legacy records without detector", async () => {
    const { useCrossfadeStore } = await import("./crossfadeStore");

    const legacyRecord = {
      songId: "legacy-song",
      bpm: 137.5,
      confidence: 0.91,
      timestamp: 1700000000000,
    };
    useCrossfadeStore.getState().addBPMInfo(legacyRecord);

    mocks.detectBPMFromBlob.mockResolvedValue({
      bpm: 120.2,
      confidence: 0.84,
      detector: BPM_DETECTOR_VERSION,
    });

    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: "audio/mpeg" });
    const analyzed = await useCrossfadeStore.getState().analyzeSongBPM("new-song", blob);

    expect(mocks.detectBPMFromBlob).toHaveBeenCalledWith(blob);
    expect(analyzed).toMatchObject({
      songId: "new-song",
      bpm: 120.2,
      confidence: 0.84,
      detector: BPM_DETECTOR_VERSION,
    });

    // Legacy record remains untouched in state and persisted storage
    const storedLegacy = useCrossfadeStore.getState().getBPMInfo("legacy-song");
    expect(storedLegacy).toEqual(legacyRecord);
    expect(storedLegacy?.detector).toBeUndefined();

    const persistedRaw = localStorage.getItem("crossfade-store-v5");
    expect(persistedRaw).not.toBeNull();
    const persisted = JSON.parse(persistedRaw!);
    expect(persisted.state.bpmDatabase).toEqual(
      expect.arrayContaining([
        legacyRecord,
        expect.objectContaining({
          songId: "new-song",
          bpm: 120.2,
          detector: BPM_DETECTOR_VERSION,
        }),
      ])
    );
  });

  it("ignores legacy undetected records when finding compatible pairs", async () => {
    const { useCrossfadeStore } = await import("./crossfadeStore");

    useCrossfadeStore.getState().addBPMInfo({
      songId: "legacy-a",
      bpm: 120,
      confidence: 0.9,
      timestamp: 1,
    });
    useCrossfadeStore.getState().addBPMInfo({
      songId: "detected-b",
      bpm: 120,
      confidence: 0.85,
      timestamp: 2,
      detector: BPM_DETECTOR_VERSION,
    });
    useCrossfadeStore.getState().addBPMInfo({
      songId: "detected-c",
      bpm: 121,
      confidence: 0.82,
      timestamp: 3,
      detector: BPM_DETECTOR_VERSION,
    });

    const pairs = useCrossfadeStore
      .getState()
      .findCompatiblePairs([{ id: "legacy-a" }, { id: "detected-b" }, { id: "detected-c" }]);

    expect(pairs).toEqual([{ from: "detected-b", to: "detected-c", score: 100 }]);
  });
});
