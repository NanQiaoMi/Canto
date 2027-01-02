export type CrossfadeCurveType = "linear" | "exponential" | "s-curve";

export interface RenderCrossfadePreviewInput {
  fromBlob: Blob;
  toBlob: Blob;
  durationSeconds: number;
  curveType: CrossfadeCurveType;
  onProgress?: (progress: number) => void;
}

const SAMPLE_RATE = 44100;

type OfflineAudioContextClass = typeof OfflineAudioContext;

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

async function decodeAudioBlob(
  OfflineContext: OfflineAudioContextClass,
  blob: Blob,
  sampleRate: number
): Promise<AudioBuffer> {
  const decodeContext = new OfflineContext(1, 1, sampleRate);
  const arrayBuffer = await blob.arrayBuffer();
  return decodeContext.decodeAudioData(arrayBuffer.slice(0));
}

/** 后一首在重叠的第 t 段（0–1）有多响；前一首是 1 减去它 */
export function fadeInAt(curveType: CrossfadeCurveType, t: number): number {
  if (curveType === "exponential") return t * t;
  if (curveType === "s-curve") return t * t * (3 - 2 * t);
  return t;
}

export function createFadeCurve(
  curveType: CrossfadeCurveType,
  direction: "in" | "out",
  points = 128
): Float32Array {
  const safePoints = Math.max(2, Math.floor(points));
  const curve = new Float32Array(safePoints);

  for (let index = 0; index < safePoints; index += 1) {
    const t = index / (safePoints - 1);
    const fadeIn = fadeInAt(curveType, t);
    curve[index] = direction === "in" ? fadeIn : 1 - fadeIn;
  }

  return curve;
}

function writeAscii(view: DataView, offset: number, value: string): void {
  for (let index = 0; index < value.length; index += 1) {
    view.setUint8(offset + index, value.charCodeAt(index));
  }
}

export function encodePcmWav(channels: Float32Array[], sampleRate: number): Blob {
  if (channels.length === 0) {
    throw new Error("Cannot encode WAV without audio channels");
  }

  const frameCount = channels[0].length;
  if (!channels.every((channel) => channel.length === frameCount)) {
    throw new Error("Cannot encode WAV with uneven channel lengths");
  }

  const bytesPerSample = 2;
  const dataLength = frameCount * channels.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);

  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataLength, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels.length, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels.length * bytesPerSample, true);
  view.setUint16(32, channels.length * bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, "data");
  view.setUint32(40, dataLength, true);

  let offset = 44;
  for (let frame = 0; frame < frameCount; frame += 1) {
    for (const channel of channels) {
      const sample = Math.max(-1, Math.min(1, channel[frame]));
      const pcm = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
      view.setInt16(offset, pcm, true);
      offset += bytesPerSample;
    }
  }

  return new Blob([buffer], { type: "audio/wav" });
}

export function encodeAudioBufferToWavBlob(audioBuffer: AudioBuffer): Blob {
  const channels = Array.from({ length: audioBuffer.numberOfChannels }, (_, channelIndex) =>
    audioBuffer.getChannelData(channelIndex)
  );
  return encodePcmWav(channels, audioBuffer.sampleRate);
}

export async function renderCrossfadePreview({
  fromBlob,
  toBlob,
  durationSeconds,
  curveType,
  onProgress,
}: RenderCrossfadePreviewInput): Promise<Blob> {
  const OfflineContext = getOfflineAudioContextConstructor();

  onProgress?.(10);
  const [fromBuffer, toBuffer] = await Promise.all([
    decodeAudioBlob(OfflineContext, fromBlob, SAMPLE_RATE),
    decodeAudioBlob(OfflineContext, toBlob, SAMPLE_RATE),
  ]);
  onProgress?.(35);
  return renderCrossfade(fromBuffer, toBuffer, { durationSeconds, curveType, onProgress });
}

interface CrossfadeOptions {
  durationSeconds: number;
  curveType: CrossfadeCurveType;
  /** 重叠前后各多带几秒，试听时听得出是怎么接过去的 */
  leadSeconds?: number;
  onProgress?: (progress: number) => void;
}

export async function renderCrossfade(
  fromBuffer: AudioBuffer,
  toBuffer: AudioBuffer,
  { durationSeconds, curveType, leadSeconds = 0, onProgress }: CrossfadeOptions
): Promise<Blob> {
  const OfflineContext = getOfflineAudioContextConstructor();

  const fadeDuration = Math.min(
    Math.max(0.25, Number.isFinite(durationSeconds) ? durationSeconds : 5),
    fromBuffer.duration,
    toBuffer.duration
  );

  if (!Number.isFinite(fadeDuration) || fadeDuration <= 0) {
    throw new Error("这两首太短，接不起来");
  }

  const channels = Math.max(fromBuffer.numberOfChannels, toBuffer.numberOfChannels, 1);
  const before = Math.min(leadSeconds, fromBuffer.duration - fadeDuration);
  const after = Math.min(leadSeconds, toBuffer.duration - fadeDuration);
  const frameCount = Math.max(1, Math.ceil((before + fadeDuration + after) * SAMPLE_RATE));
  const renderContext = new OfflineContext(channels, frameCount, SAMPLE_RATE);

  const fromSource = renderContext.createBufferSource();
  fromSource.buffer = fromBuffer;
  const toSource = renderContext.createBufferSource();
  toSource.buffer = toBuffer;

  const fromGain = renderContext.createGain();
  const toGain = renderContext.createGain();
  fromGain.gain.setValueCurveAtTime(createFadeCurve(curveType, "out"), before, fadeDuration);
  toGain.gain.setValueCurveAtTime(createFadeCurve(curveType, "in"), before, fadeDuration);

  fromSource.connect(fromGain).connect(renderContext.destination);
  toSource.connect(toGain).connect(renderContext.destination);

  const fromStart = Math.max(0, fromBuffer.duration - fadeDuration - before);
  fromSource.start(0, fromStart, before + fadeDuration);
  toSource.start(before, 0, fadeDuration + after);
  onProgress?.(70);

  const rendered = await renderContext.startRendering();
  onProgress?.(95);

  const outputBlob = encodeAudioBufferToWavBlob(rendered);
  onProgress?.(100);
  return outputBlob;
}

/** 只留下一首歌的开头或结尾：整首解开有几十 MB，用不着一直占着 */
export async function loadSongEdge(
  blob: Blob,
  part: "start" | "end",
  seconds: number
): Promise<AudioBuffer> {
  const OfflineContext = getOfflineAudioContextConstructor();
  const whole = await decodeAudioBlob(OfflineContext, blob, SAMPLE_RATE);
  const length = Math.min(whole.length, Math.round(seconds * whole.sampleRate));
  const from = part === "start" ? 0 : whole.length - length;
  const edge = new OfflineContext(1, 1, whole.sampleRate).createBuffer(
    whole.numberOfChannels,
    length,
    whole.sampleRate
  );
  for (let channel = 0; channel < whole.numberOfChannels; channel += 1) {
    edge.copyToChannel(whole.getChannelData(channel).subarray(from, from + length), channel);
  }
  return edge;
}

/** 每一小段最响有多响（0–1） */
export function readPeaks(buffer: AudioBuffer, perSecond: number): number[] {
  const data = buffer.getChannelData(0);
  const size = buffer.sampleRate / perSecond;
  return Array.from({ length: Math.floor(data.length / size) }, (_, index) => {
    let peak = 0;
    for (let i = Math.floor(index * size); i < (index + 1) * size; i += 1) {
      peak = Math.max(peak, Math.abs(data[i] ?? 0));
    }
    return Math.min(1, peak);
  });
}
