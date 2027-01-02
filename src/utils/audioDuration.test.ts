import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FALLBACK_DURATION_SECONDS, readAudioDuration } from "./audioDuration";

type ProbeOutcome = "loadedmetadata" | "error" | "stalled";

function setVisibility(state: DocumentVisibilityState) {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
}

describe("readAudioDuration", () => {
  const file = new File([new Uint8Array([1, 2, 3])], "song.mp3", { type: "audio/mpeg" });
  const decodeAudioData = vi.fn();
  let outcome: ProbeOutcome;
  let probes: number;

  beforeEach(() => {
    outcome = "loadedmetadata";
    probes = 0;
    decodeAudioData.mockReset().mockResolvedValue({ duration: 95.4 });
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:probe");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    vi.stubGlobal(
      "Audio",
      class {
        duration = 123;
        private listeners = new Map<string, () => void>();
        constructor() {
          probes += 1;
        }
        addEventListener(event: string, callback: () => void) {
          this.listeners.set(event, callback);
        }
        set src(_value: string) {
          queueMicrotask(() => this.listeners.get(outcome)?.());
        }
      }
    );
    vi.stubGlobal(
      "OfflineAudioContext",
      class {
        decodeAudioData = decodeAudioData;
      }
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("reads metadata without decoding while the page is visible", async () => {
    setVisibility("visible");
    await expect(readAudioDuration(file)).resolves.toBe(123);
    expect(decodeAudioData).not.toHaveBeenCalled();
  });

  it("decodes directly while the page is hidden instead of waiting for the timeout", async () => {
    setVisibility("hidden");
    outcome = "stalled";
    await expect(readAudioDuration(file)).resolves.toBe(95.4);
    expect(probes).toBe(0);
  });

  it("decodes when metadata times out, and only then falls back", async () => {
    vi.useFakeTimers();
    setVisibility("visible");
    outcome = "stalled";

    const decoded = readAudioDuration(file);
    await vi.advanceTimersByTimeAsync(3000);
    await expect(decoded).resolves.toBe(95.4);

    decodeAudioData.mockRejectedValue(new Error("cannot decode"));
    const fallback = readAudioDuration(file);
    await vi.advanceTimersByTimeAsync(3000);
    await expect(fallback).resolves.toBe(FALLBACK_DURATION_SECONDS);
  });

  it("still reports broken files, visible or hidden", async () => {
    outcome = "error";
    decodeAudioData.mockRejectedValue(new Error("cannot decode"));
    setVisibility("visible");
    await expect(readAudioDuration(file)).rejects.toThrow("音频文件损坏或格式不受支持");
    setVisibility("hidden");
    await expect(readAudioDuration(file)).rejects.toThrow("音频文件损坏或格式不受支持");
  });
});
