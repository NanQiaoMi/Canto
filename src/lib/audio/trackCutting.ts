/**
 * Whole-album cutting: pure helpers shared by the panel and the conversion worker,
 * plus the client that runs a cut on the bounded worker pool.
 */
import type { AudioWorkerPool } from "./workerPool";

export type CutFormat = "mp3" | "wav" | "flac" | "aac";
export type CutNaming = "title" | "number_title" | "number";

export interface CutTrackRequest {
  trackNumber: number;
  title: string;
  performer: string;
  startTime: number;
  /** Seconds; 0 means "until the end of the file" (last track of a CUE sheet). */
  duration: number;
}

export interface CutRequest {
  /** Mounted read-only in the worker, so the album is never copied into memory as a whole. */
  file: Blob;
  sourceFormat: string;
  tracks: CutTrackRequest[];
  format: CutFormat;
  bitrate: number;
  writeMetadata: boolean;
  album?: string;
  albumPerformer?: string;
  totalTracks: number;
  /** Highest sample rate for lossless output of DSD sources; defaults to 176.4 kHz. */
  dsdSampleRate?: number;
  /** Triangular dither when a DSD source is reduced to 24-bit PCM. */
  dither?: boolean;
  /** Copies the tags of the source file instead of dropping them. */
  keepSourceTags?: boolean;
}

export interface CutTrackUpdate {
  trackNumber: number;
  status: "cutting" | "completed" | "error";
  progress?: number;
  outputBuffer?: ArrayBuffer;
  error?: string;
}

export interface ProbedAudio {
  /** Seconds, or null when the container does not report a length. */
  duration: number | null;
  sampleRate: number;
  channels: string;
  highResolution: boolean;
  dsd: boolean;
}

const OUTPUTS: Record<CutFormat, { extension: string; mimeType: string }> = {
  mp3: { extension: "mp3", mimeType: "audio/mpeg" },
  wav: { extension: "wav", mimeType: "audio/wav" },
  flac: { extension: "flac", mimeType: "audio/flac" },
  // Raw .aac cannot hold tags, so AAC goes into an MP4 container.
  aac: { extension: "m4a", mimeType: "audio/mp4" },
};

const LOSSY_SAMPLE_RATES = [32000, 44100, 48000];

export function getCutOutput(format: CutFormat) {
  return OUTPUTS[format];
}

/** Extension of a finished file; the format setting may have changed since it was cut. */
export function getCutExtension(blob: Blob): string {
  return Object.values(OUTPUTS).find((item) => item.mimeType === blob.type)?.extension ?? "bin";
}

/** Reads the stream summary FFmpeg prints for `-i`; null when there is no audio stream. */
export function parseProbeLog(lines: string[]): ProbedAudio | null {
  const text = lines.join("\n");
  const audio = /Stream #\d+:\d+.*?: Audio: (.+)/.exec(text)?.[1];
  if (!audio) return null;
  const length = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(text);
  const layout = /(\d+) Hz, ([^,]+)/.exec(audio);
  return {
    duration: length ? Number(length[1]) * 3600 + Number(length[2]) * 60 + Number(length[3]) : null,
    sampleRate: Number(layout?.[1] ?? 44100),
    channels: layout?.[2].trim() ?? "stereo",
    highResolution: /\((?:24|32) bit\)|pcm_[suf](?:24|32|64)|\bs32p?\b|\bdsd_/.test(audio),
    dsd: /\bdsd_/.test(audio),
  };
}

function getSampleRate(format: CutFormat, source: ProbedAudio, dsdSampleRate = 176400): number {
  if (format === "wav" || format === "flac") {
    // DSD decodes to 352.8 kHz and up; 176.4 kHz keeps the audible band in a playable file.
    return source.dsd ? Math.min(source.sampleRate, dsdSampleRate) : source.sampleRate;
  }
  if (LOSSY_SAMPLE_RATES.includes(source.sampleRate)) return source.sampleRate;
  return source.sampleRate % 48000 === 0 ? 48000 : 44100;
}

export function buildCutArgs(
  request: Omit<CutRequest, "file" | "sourceFormat" | "tracks">,
  track: CutTrackRequest,
  source: ProbedAudio,
  input: string,
  output: string
): string[] {
  const { format, bitrate } = request;
  // -ss before -i seeks fast; because we always re-encode, FFmpeg still trims to the exact sample.
  const args = ["-ss", track.startTime.toFixed(6), "-i", input];
  if (track.duration > 0) args.push("-t", track.duration.toFixed(6));
  args.push("-map", "0:a:0", "-map_metadata", request.keepSourceTags ? "0" : "-1");
  args.push("-map_chapters", "-1");

  if (request.writeMetadata) {
    const tags: Record<string, string | undefined> = {
      title: track.title,
      artist: track.performer,
      album: request.album,
      album_artist: request.albumPerformer,
      track: `${track.trackNumber}/${request.totalTracks}`,
    };
    for (const [key, value] of Object.entries(tags)) {
      if (value) args.push("-metadata", `${key}=${value}`);
    }
  }

  const sampleRate = getSampleRate(format, source, request.dsdSampleRate);
  if (request.dither && source.dsd) {
    const dither = "osf=s32:output_sample_bits=24:dither_method=triangular";
    args.push("-af", `aresample=${sampleRate}:${dither}`);
  }
  args.push("-ar", String(sampleRate));
  if (format === "flac") {
    args.push("-c:a", "flac", "-sample_fmt", source.highResolution ? "s32" : "s16");
  } else if (format === "wav") {
    args.push("-c:a", source.highResolution ? "pcm_s24le" : "pcm_s16le");
  } else if (format === "aac") {
    args.push("-c:a", "aac", "-b:a", `${bitrate}k`);
  } else {
    if (source.channels !== "mono" && source.channels !== "stereo") args.push("-ac", "2");
    args.push("-c:a", "libmp3lame", "-b:a", `${bitrate}k`, "-id3v2_version", "3");
  }
  args.push("-y", output);
  return args;
}

/** Seconds the cut should contain, or null when the source length is unknown. */
export function getExpectedDuration(track: CutTrackRequest, source: ProbedAudio): number | null {
  if (track.duration > 0) return track.duration;
  return source.duration === null ? null : source.duration - track.startTime;
}

function sanitizeFileName(name: string): string {
  const cleaned = name
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_")
    .slice(0, 120)
    .replace(/[. ]+$/, "")
    .trim();
  return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(cleaned) ? `_${cleaned}` : cleaned;
}

export function buildCutFileName(
  track: Pick<CutTrackRequest, "trackNumber" | "title">,
  naming: CutNaming,
  extension: string
): string {
  const number = String(track.trackNumber).padStart(2, "0");
  const title = sanitizeFileName(track.title);
  const base =
    naming === "number" || !title ? number : naming === "title" ? title : `${number} - ${title}`;
  return `${base}.${extension}`;
}

export interface RunTrackCuttingInput {
  pool: AudioWorkerPool;
  request: CutRequest;
  onTrackCutting: (trackNumber: number, progress: number) => void;
  onTrackCompleted: (trackNumber: number, output: Blob) => void;
  onTrackError: (trackNumber: number, error: string) => void;
}

/**
 * Resolves once every requested track was reported; a failed track does not stop the others.
 * Cancel with `pool.terminateAll()`, which rejects this promise.
 */
export async function runTrackCuttingWorkerTask({
  pool,
  request,
  onTrackCutting,
  onTrackCompleted,
  onTrackError,
}: RunTrackCuttingInput): Promise<void> {
  const { mimeType } = getCutOutput(request.format);
  await pool.execute(
    { type: "cut", data: request },
    {
      // Album length decides how long this takes; the user can cancel at any time.
      timeoutMs: 0,
      onProgress: (_progress, data) => {
        const track = data.track as CutTrackUpdate | undefined;
        if (!track) return;
        if (track.status === "cutting") {
          onTrackCutting(track.trackNumber, track.progress ?? 0);
        } else if (track.status === "completed" && track.outputBuffer?.byteLength) {
          onTrackCompleted(track.trackNumber, new Blob([track.outputBuffer], { type: mimeType }));
        } else {
          onTrackError(track.trackNumber, track.error || "没有生成文件");
        }
      },
    }
  );
}
