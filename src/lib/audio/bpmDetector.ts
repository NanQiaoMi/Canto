import {
  BPM_MAX_ANALYSIS_SECONDS,
  BPM_TARGET_SAMPLE_RATE,
  detectBPMFromPCM,
  type BPMDetectionResult,
} from "./bpmAlgorithm";
import type { BPMWorkerRequest, BPMWorkerResponse } from "./bpmDetector.worker";
import { createAudioWorker } from "./workerCapabilities";

export type { BPMDetectionResult } from "./bpmAlgorithm";
export {
  BPM_MAX,
  BPM_MAX_ANALYSIS_SECONDS,
  BPM_MIN,
  BPM_TARGET_SAMPLE_RATE,
  detectBPMFromPCM,
} from "./bpmAlgorithm";

type OfflineAudioContextClass = typeof OfflineAudioContext;

const WORKER_TIMEOUT_MS = 15000;

let sharedWorker: Worker | null = null;
let nextRequestId = 1;

function getOfflineAudioContextConstructor(): OfflineAudioContextClass {
  const scope = globalThis as typeof globalThis & {
    webkitOfflineAudioContext?: OfflineAudioContextClass;
  };
  const OfflineContext = scope.OfflineAudioContext || scope.webkitOfflineAudioContext;
  if (!OfflineContext) {
    throw new Error("OfflineAudioContext is not available");
  }
  return OfflineContext;
}

export function computeAnalysisWindow(
  durationSeconds: number,
  maxSeconds: number = BPM_MAX_ANALYSIS_SECONDS
): { startOffset: number; windowDuration: number } {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return { startOffset: 0, windowDuration: 0 };
  }
  const windowDuration = Math.min(durationSeconds, maxSeconds);
  const startOffset = durationSeconds > maxSeconds ? (durationSeconds - maxSeconds) / 2 : 0;
  return { startOffset, windowDuration };
}

/**
 * Decodes an audio Blob and downsamples the middle 60 seconds (or full track if
 * shorter) to mono ~11 kHz PCM via OfflineAudioContext.
 */
export async function decodeAndDownsampleForBPM(
  audioBlob: Blob
): Promise<{ samples: Float32Array; sampleRate: number }> {
  const OfflineContext = getOfflineAudioContextConstructor();
  const decodeContext = new OfflineContext(1, 1, BPM_TARGET_SAMPLE_RATE);
  const arrayBuffer = await audioBlob.arrayBuffer();
  const decoded = await decodeContext.decodeAudioData(arrayBuffer.slice(0));

  const { startOffset, windowDuration } = computeAnalysisWindow(decoded.duration);
  if (windowDuration <= 0) {
    return { samples: new Float32Array(0), sampleRate: BPM_TARGET_SAMPLE_RATE };
  }

  const frameCount = Math.max(1, Math.floor(windowDuration * BPM_TARGET_SAMPLE_RATE));
  const renderContext = new OfflineContext(1, frameCount, BPM_TARGET_SAMPLE_RATE);
  const source = renderContext.createBufferSource();
  source.buffer = decoded;
  source.connect(renderContext.destination);
  source.start(0, startOffset, windowDuration);

  const rendered = await renderContext.startRendering();
  const channel = rendered.getChannelData(0);
  // Copy into a standalone buffer so transferring to the worker never detaches shared views.
  const samples = new Float32Array(channel.length);
  samples.set(channel);
  return { samples, sampleRate: rendered.sampleRate || BPM_TARGET_SAMPLE_RATE };
}

function getOrCreateBPMWorker(): Worker | null {
  if (sharedWorker) {
    return sharedWorker;
  }
  try {
    const workerUrl = new URL("./bpmDetector.worker.ts", import.meta.url);
    sharedWorker = createAudioWorker(workerUrl);
    return sharedWorker;
  } catch {
    return null;
  }
}

function resetSharedWorker(): void {
  if (sharedWorker) {
    try {
      sharedWorker.terminate();
    } catch {
      // Ignore cleanup errors.
    }
    sharedWorker = null;
  }
}

/**
 * Runs onset-autocorrelation BPM detection in a Web Worker when available,
 * falling back safely to the main thread in environments without Worker support.
 */
export async function detectBPMInWorker(
  samples: Float32Array,
  sampleRate: number
): Promise<BPMDetectionResult> {
  const worker = getOrCreateBPMWorker();
  if (!worker) {
    return detectBPMFromPCM(samples, sampleRate);
  }

  const requestId = nextRequestId++;
  const payload = new Float32Array(samples);

  return new Promise<BPMDetectionResult>((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      resetSharedWorker();
      reject(new Error("BPM detection worker timed out"));
    }, WORKER_TIMEOUT_MS);

    const handleMessage = (event: MessageEvent<BPMWorkerResponse>) => {
      if (event.data?.id !== requestId) return;
      cleanup();
      if (event.data.ok && event.data.result) {
        resolve(event.data.result);
      } else {
        reject(new Error(event.data.error || "BPM detection failed"));
      }
    };

    const handleError = (event: ErrorEvent) => {
      cleanup();
      resetSharedWorker();
      reject(new Error(event.message || "BPM detection worker error"));
    };

    const cleanup = () => {
      clearTimeout(timer);
      worker.removeEventListener("message", handleMessage);
      worker.removeEventListener("error", handleError);
    };

    worker.addEventListener("message", handleMessage);
    worker.addEventListener("error", handleError);

    try {
      const request: BPMWorkerRequest = {
        id: requestId,
        samples: payload,
        sampleRate,
      };
      worker.postMessage(request, [payload.buffer]);
    } catch {
      cleanup();
      resetSharedWorker();
      resolve(detectBPMFromPCM(samples, sampleRate));
    }
  });
}

export async function detectBPMFromBlob(audioBlob: Blob): Promise<BPMDetectionResult> {
  const { samples, sampleRate } = await decodeAndDownsampleForBPM(audioBlob);
  return detectBPMInWorker(samples, sampleRate);
}

export function disposeBPMWorker(): void {
  resetSharedWorker();
}
