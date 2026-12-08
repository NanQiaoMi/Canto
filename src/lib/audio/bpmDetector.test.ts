import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BPM_MAX_ANALYSIS_SECONDS,
  BPM_TARGET_SAMPLE_RATE,
  computeAnalysisWindow,
  detectBPMFromBlob,
  detectBPMFromPCM,
  detectBPMInWorker,
  disposeBPMWorker,
} from "./bpmDetector";
import { BPM_DETECTOR_VERSION, BPM_LOW_CONFIDENCE_THRESHOLD, isLowConfidenceBPM } from "./bpmInfo";

/**
 * Generates a synthetic rhythmic pulse train (short exponentially-decaying
 * percussive clicks) at the requested tempo.
 */
function generateClickTrain(
  bpm: number,
  durationSeconds = 20,
  sampleRate = BPM_TARGET_SAMPLE_RATE
): Float32Array {
  const totalSamples = Math.floor(durationSeconds * sampleRate);
  const samples = new Float32Array(totalSamples);
  const beatIntervalSamples = (60 / bpm) * sampleRate;
  const clickLengthSamples = Math.floor(0.025 * sampleRate);

  for (let beat = 0; ; beat += 1) {
    const start = Math.round(beat * beatIntervalSamples);
    if (start >= totalSamples) break;
    const end = Math.min(totalSamples, start + clickLengthSamples);
    for (let i = start; i < end; i += 1) {
      const t = (i - start) / sampleRate;
      const env = Math.exp(-t * 140);
      samples[i] += env * Math.sin(2 * Math.PI * 180 * t);
    }
  }

  return samples;
}

function generateDeterministicNoise(
  durationSeconds = 20,
  sampleRate = BPM_TARGET_SAMPLE_RATE
): Float32Array {
  const totalSamples = Math.floor(durationSeconds * sampleRate);
  const samples = new Float32Array(totalSamples);
  let seed = 0x12345678;
  for (let i = 0; i < totalSamples; i += 1) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    samples[i] = (seed / 0xffffffff) * 2 - 1;
  }
  return samples;
}

describe("bpmDetector", () => {
  afterEach(() => {
    disposeBPMWorker();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each([85, 120, 150, 96, 172])(
    "detects synthetic click train at %i BPM within <= 3 BPM error",
    (targetBpm) => {
      const pcm = generateClickTrain(targetBpm, 24, BPM_TARGET_SAMPLE_RATE);
      const result = detectBPMFromPCM(pcm, BPM_TARGET_SAMPLE_RATE);

      expect(result.detector).toBe(BPM_DETECTOR_VERSION);
      expect(Math.abs(result.bpm - targetBpm)).toBeLessThanOrEqual(3);
      expect(result.confidence).toBeGreaterThanOrEqual(BPM_LOW_CONFIDENCE_THRESHOLD);
      expect(
        isLowConfidenceBPM({
          songId: "test",
          ...result,
          timestamp: Date.now(),
        })
      ).toBe(false);
    }
  );

  it("returns zero confidence for silence", () => {
    const silence = new Float32Array(BPM_TARGET_SAMPLE_RATE * 10);
    const result = detectBPMFromPCM(silence, BPM_TARGET_SAMPLE_RATE);

    expect(result).toEqual({
      bpm: 0,
      confidence: 0,
      detector: BPM_DETECTOR_VERSION,
    });
    expect(
      isLowConfidenceBPM({
        songId: "silence",
        ...result,
        timestamp: Date.now(),
      })
    ).toBe(true);
  });

  it("returns low confidence for white noise", () => {
    const noise = generateDeterministicNoise(20, BPM_TARGET_SAMPLE_RATE);
    const result = detectBPMFromPCM(noise, BPM_TARGET_SAMPLE_RATE);

    expect(result.detector).toBe(BPM_DETECTOR_VERSION);
    expect(result.confidence).toBeLessThan(BPM_LOW_CONFIDENCE_THRESHOLD);
    expect(
      isLowConfidenceBPM({
        songId: "noise",
        ...result,
        timestamp: Date.now(),
      })
    ).toBe(true);
  });

  it("returns zero confidence for clips shorter than 2 seconds", () => {
    const shortClip = generateClickTrain(120, 1.2, BPM_TARGET_SAMPLE_RATE);
    const result = detectBPMFromPCM(shortClip, BPM_TARGET_SAMPLE_RATE);

    expect(result.bpm).toBe(0);
    expect(result.confidence).toBe(0);
    expect(result.detector).toBe(BPM_DETECTOR_VERSION);
  });

  it("slices the middle 60 seconds for long tracks and keeps full duration for short tracks", () => {
    expect(computeAnalysisWindow(240, BPM_MAX_ANALYSIS_SECONDS)).toEqual({
      startOffset: 90,
      windowDuration: 60,
    });
    expect(computeAnalysisWindow(35, BPM_MAX_ANALYSIS_SECONDS)).toEqual({
      startOffset: 0,
      windowDuration: 35,
    });
    expect(computeAnalysisWindow(0, BPM_MAX_ANALYSIS_SECONDS)).toEqual({
      startOffset: 0,
      windowDuration: 0,
    });
  });

  it("downsamples middle 60s via OfflineAudioContext and falls back to main thread without Worker", async () => {
    const pcm120 = generateClickTrain(120, 16, BPM_TARGET_SAMPLE_RATE);
    const startSpy = vi.fn();
    const renderArgs: Array<{ channels: number; length: number; sampleRate: number }> = [];

    class FakeOfflineAudioContext {
      destination = {};
      constructor(channels: number, length: number, sampleRate: number) {
        renderArgs.push({ channels, length, sampleRate });
      }
      async decodeAudioData() {
        return {
          duration: 180,
          sampleRate: 44100,
          numberOfChannels: 2,
          length: 180 * 44100,
          getChannelData: () => new Float32Array(1),
        };
      }
      createBufferSource() {
        return {
          buffer: null,
          connect: vi.fn(),
          start: startSpy,
        };
      }
      async startRendering() {
        return {
          sampleRate: BPM_TARGET_SAMPLE_RATE,
          numberOfChannels: 1,
          length: pcm120.length,
          getChannelData: () => pcm120,
        };
      }
    }

    vi.stubGlobal("OfflineAudioContext", FakeOfflineAudioContext);
    vi.stubGlobal("Worker", undefined);

    const blob = new Blob([new Uint8Array([1, 2, 3, 4])], { type: "audio/mpeg" });
    const result = await detectBPMFromBlob(blob);

    expect(startSpy).toHaveBeenCalledWith(0, 60, 60);
    expect(renderArgs[1]).toEqual({
      channels: 1,
      length: 60 * BPM_TARGET_SAMPLE_RATE,
      sampleRate: BPM_TARGET_SAMPLE_RATE,
    });
    expect(Math.abs(result.bpm - 120)).toBeLessThanOrEqual(3);
    expect(result.detector).toBe(BPM_DETECTOR_VERSION);
  });

  it("dispatches PCM to Web Worker with transferable ArrayBuffer when Worker is available", async () => {
    const postMessageSpy = vi.fn();

    class FakeWorker {
      private listeners = new Map<string, Set<(event: MessageEvent) => void>>();
      addEventListener(type: string, listener: (event: MessageEvent) => void) {
        if (!this.listeners.has(type)) this.listeners.set(type, new Set());
        this.listeners.get(type)!.add(listener);
      }
      removeEventListener(type: string, listener: (event: MessageEvent) => void) {
        this.listeners.get(type)?.delete(listener);
      }
      postMessage(
        message: { id: number; samples: Float32Array; sampleRate: number },
        transfer?: Transferable[]
      ) {
        postMessageSpy(message, transfer);
        const result = detectBPMFromPCM(message.samples, message.sampleRate);
        queueMicrotask(() => {
          this.listeners
            .get("message")
            ?.forEach((listener) =>
              listener({ data: { id: message.id, ok: true, result } } as MessageEvent)
            );
        });
      }
      terminate() {}
    }

    vi.stubGlobal("Worker", FakeWorker);

    const pcm150 = generateClickTrain(150, 16, BPM_TARGET_SAMPLE_RATE);
    const result = await detectBPMInWorker(pcm150, BPM_TARGET_SAMPLE_RATE);

    expect(postMessageSpy).toHaveBeenCalledTimes(1);
    const [postedMsg, transfer] = postMessageSpy.mock.calls[0];
    expect(transfer).toHaveLength(1);
    expect(transfer[0]).toBe(postedMsg.samples.buffer);
    expect(Math.abs(result.bpm - 150)).toBeLessThanOrEqual(3);
    expect(result.detector).toBe(BPM_DETECTOR_VERSION);
  });
});
