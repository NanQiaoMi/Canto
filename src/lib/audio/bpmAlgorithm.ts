import { BPM_DETECTOR_VERSION } from "./bpmInfo";

export const BPM_TARGET_SAMPLE_RATE = 11025;
export const BPM_MAX_ANALYSIS_SECONDS = 60;
export const BPM_MIN = 60;
export const BPM_MAX = 200;

const MIN_ANALYSIS_SECONDS = 2;
const HOP_SECONDS = 0.008;
const SILENCE_PEAK_THRESHOLD = 1e-4;
const TEMPO_PRIOR_CENTER = 120;
const TEMPO_PRIOR_SIGMA_OCTAVES = 1.0;

export interface BPMDetectionResult {
  bpm: number;
  confidence: number;
  detector: string;
}

function emptyResult(): BPMDetectionResult {
  return {
    bpm: 0,
    confidence: 0,
    detector: BPM_DETECTOR_VERSION,
  };
}

function tempoPrior(bpm: number): number {
  const octaves = Math.log2(bpm / TEMPO_PRIOR_CENTER);
  return Math.exp(-0.5 * (octaves / TEMPO_PRIOR_SIGMA_OCTAVES) ** 2);
}

/**
 * Pure PCM onset-strength envelope + normalized autocorrelation BPM detector.
 * Runs identically in the Web Worker and in the main-thread fallback.
 */
export function detectBPMFromPCM(samples: Float32Array, sampleRate: number): BPMDetectionResult {
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
    return emptyResult();
  }

  const duration = samples.length / sampleRate;
  if (duration < MIN_ANALYSIS_SECONDS) {
    return emptyResult();
  }

  let peak = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const abs = Math.abs(samples[i]);
    if (abs > peak) peak = abs;
  }
  if (peak < SILENCE_PEAK_THRESHOLD) {
    return emptyResult();
  }

  const hopSize = Math.max(1, Math.round(sampleRate * HOP_SECONDS));
  const frameSize = hopSize * 2;
  const numFrames = Math.floor((samples.length - frameSize) / hopSize) + 1;
  if (numFrames < 4) {
    return emptyResult();
  }

  const envRate = sampleRate / hopSize;
  const onset = new Float32Array(numFrames);
  let prevEnergy = 0;
  let onsetSum = 0;

  for (let frame = 0; frame < numFrames; frame += 1) {
    const start = frame * hopSize;
    let sumSq = 0;
    for (let j = 0; j < frameSize; j += 1) {
      const s = samples[start + j];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / frameSize);
    const energy = Math.log1p(100 * rms);
    const diff = frame === 0 ? 0 : Math.max(0, energy - prevEnergy);
    onset[frame] = diff;
    onsetSum += diff;
    prevEnergy = energy;
  }

  const mean = onsetSum / numFrames;
  let varianceSum = 0;
  for (let i = 0; i < numFrames; i += 1) {
    const centered = onset[i] - mean;
    onset[i] = centered;
    varianceSum += centered * centered;
  }

  if (varianceSum < 1e-12) {
    return emptyResult();
  }

  const minLag = Math.max(2, Math.floor((60 / BPM_MAX) * envRate));
  const maxLag = Math.min(numFrames - 2, Math.ceil((60 / BPM_MIN) * envRate));
  if (maxLag <= minLag) {
    return emptyResult();
  }

  const corrStart = Math.max(1, minLag - 1);
  const corrEnd = Math.min(numFrames - 1, maxLag + 1);
  const correlations = new Float32Array(corrEnd - corrStart + 1);

  for (let lag = corrStart; lag <= corrEnd; lag += 1) {
    let dot = 0;
    let normA = 0;
    let normB = 0;
    const limit = numFrames - lag;
    for (let i = 0; i < limit; i += 1) {
      const a = onset[i];
      const b = onset[i + lag];
      dot += a * b;
      normA += a * a;
      normB += b * b;
    }
    const denom = Math.sqrt(normA * normB);
    correlations[lag - corrStart] = denom > 1e-12 ? dot / denom : 0;
  }

  let bestLag = minLag;
  let bestWeighted = -Infinity;
  let bestRaw = 0;

  for (let lag = minLag; lag <= maxLag; lag += 1) {
    const raw = correlations[lag - corrStart];
    const candidateBPM = (60 * envRate) / lag;
    const weighted = raw * tempoPrior(candidateBPM);
    if (weighted > bestWeighted) {
      bestWeighted = weighted;
      bestLag = lag;
      bestRaw = raw;
    }
  }

  if (bestRaw <= 0) {
    return emptyResult();
  }

  let refinedLag = bestLag;
  if (bestLag > corrStart && bestLag < corrEnd) {
    const y0 = correlations[bestLag - 1 - corrStart];
    const y1 = correlations[bestLag - corrStart];
    const y2 = correlations[bestLag + 1 - corrStart];
    const denom = y0 - 2 * y1 + y2;
    if (denom < -1e-9) {
      const delta = Math.max(-0.5, Math.min(0.5, (0.5 * (y0 - y2)) / denom));
      refinedLag = bestLag + delta;
    }
  }

  const rawBPM = (60 * envRate) / refinedLag;
  const clampedBPM = Math.max(BPM_MIN, Math.min(BPM_MAX, rawBPM));
  const roundedBPM = Math.round(clampedBPM * 10) / 10;
  const confidence = Math.round(Math.max(0, Math.min(1, bestRaw)) * 1000) / 1000;

  return {
    bpm: roundedBPM,
    confidence,
    detector: BPM_DETECTOR_VERSION,
  };
}
