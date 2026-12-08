/// <reference lib="webworker" />

import { detectBPMFromPCM, type BPMDetectionResult } from "./bpmAlgorithm";

export interface BPMWorkerRequest {
  id: number;
  samples: Float32Array;
  sampleRate: number;
}

export interface BPMWorkerResponse {
  id: number;
  ok: boolean;
  result?: BPMDetectionResult;
  error?: string;
}

self.onmessage = (event: MessageEvent<BPMWorkerRequest>) => {
  const { id, samples, sampleRate } = event.data;

  try {
    const result = detectBPMFromPCM(samples, sampleRate);
    const response: BPMWorkerResponse = { id, ok: true, result };
    self.postMessage(response);
  } catch (error) {
    const response: BPMWorkerResponse = {
      id,
      ok: false,
      error: error instanceof Error ? error.message : "BPM detection failed",
    };
    self.postMessage(response);
  }
};
