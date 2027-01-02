/// <reference lib="webworker" />

import { FFmpeg, type FFFSType } from "@ffmpeg/ffmpeg";
import {
  buildConvertArgs,
  getConvertOutput,
  type ConvertSettings,
} from "@/lib/audio/formatConversion";
import {
  buildCutArgs,
  getCutOutput,
  getExpectedDuration,
  parseProbeLog,
  type CutRequest,
  type CutTrackRequest,
  type CutTrackUpdate,
  type ProbedAudio,
} from "@/lib/audio/trackCutting";

export type FFmpegCoreSource = "local" | "cdn";

export const LOCAL_FFMPEG_CORE_BASE_URL = "/ffmpeg-core";
export const CDN_FFMPEG_CORE_BASE_URL = "https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd";

let ffmpeg: FFmpeg | null = null;
let coreSource: FFmpegCoreSource | null = null;
/** Log of the current exec; stream details and failure reasons are only reported there. */
let execLog: string[] = [];
let onEncodedTime: ((seconds: number) => void) | null = null;

interface ConversionMessage {
  type: "convert";
  data: ConvertSettings & {
    /** Input audio bytes, transferred from the main thread (sender copy is detached). */
    fileBuffer: ArrayBuffer;
    sourceFormat: string;
  };
}

interface CutMessage {
  type: "cut";
  data: CutRequest;
}

interface ConversionReply {
  outputBuffer: ArrayBuffer;
  outputType: string;
  coreSource: FFmpegCoreSource;
}

const hasCoreAsset = async (url: string): Promise<boolean> => {
  try {
    const response = await fetch(url, { method: "HEAD" });
    return response.ok;
  } catch {
    return false;
  }
};

/**
 * Prefers the app-hosted core (works offline / in Electron) and only falls back
 * to unpkg when the assets are missing. Run `npm run fetch:ffmpeg-core` to
 * populate `public/ffmpeg-core/` before a release build.
 */
export const resolveFFmpegCoreSource = async (): Promise<{
  baseURL: string;
  source: FFmpegCoreSource;
}> => {
  const localJs = `${LOCAL_FFMPEG_CORE_BASE_URL}/ffmpeg-core.js`;
  const localWasm = `${LOCAL_FFMPEG_CORE_BASE_URL}/ffmpeg-core.wasm`;
  if ((await hasCoreAsset(localJs)) && (await hasCoreAsset(localWasm))) {
    return { baseURL: LOCAL_FFMPEG_CORE_BASE_URL, source: "local" };
  }

  console.warn(
    `[Conversion Worker] self-hosted FFmpeg core missing under ${LOCAL_FFMPEG_CORE_BASE_URL}; ` +
      "falling back to unpkg CDN (offline conversion unavailable). Run `npm run fetch:ffmpeg-core`."
  );
  return { baseURL: CDN_FFMPEG_CORE_BASE_URL, source: "cdn" };
};

const toBlobURL = async (url: string, mimeType: string) => {
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`Failed to load ${url} (HTTP ${resp.status})`);
  }
  const body = await resp.blob();
  return URL.createObjectURL(new Blob([body], { type: mimeType }));
};

const loadCore = async (baseURL: string): Promise<FFmpeg> => {
  const instance = new FFmpeg();
  instance.on("log", ({ message }) => {
    execLog.push(message);
    console.log("[FFmpeg Worker Log]:", message);
  });
  instance.on("progress", ({ time }) => onEncodedTime?.(time / 1_000_000));
  await instance.load({
    coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, "text/javascript"),
    wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, "application/wasm"),
  });
  return instance;
};

const loadFFmpeg = async (): Promise<{ instance: FFmpeg; source: FFmpegCoreSource }> => {
  if (ffmpeg && coreSource) {
    return { instance: ffmpeg, source: coreSource };
  }

  const resolved = await resolveFFmpegCoreSource();
  try {
    ffmpeg = await loadCore(resolved.baseURL);
    coreSource = resolved.source;
  } catch (error) {
    if (resolved.source !== "local") throw error;
    console.warn("[Conversion Worker] self-hosted core failed to load; retrying unpkg CDN", error);
    ffmpeg = await loadCore(CDN_FFMPEG_CORE_BASE_URL);
    coreSource = "cdn";
  }

  return { instance: ffmpeg, source: coreSource };
};

/** Returns an ArrayBuffer that owns exactly `bytes` so it can be transferred. */
const toTransferableBuffer = (bytes: Uint8Array): ArrayBuffer => {
  // slice() copies views that share a larger backing store; transfer would otherwise move the whole store.
  return bytes.slice().buffer as ArrayBuffer;
};

const CUT_MOUNT = "/cut-source";
// Type-only import: the package's Node build, used while prerendering, does not export the enum.
const WORKERFS = "WORKERFS" as FFFSType;

/** A problem with one track; the FFmpeg instance is still usable afterwards. */
class TrackCutError extends Error {}

const runFFmpeg = async (instance: FFmpeg, args: string[]) => {
  execLog = [];
  const exitCode = await instance.exec(args);
  return { exitCode, log: execLog };
};

const discardFFmpeg = () => {
  ffmpeg?.terminate();
  ffmpeg = null;
};

const toBytes = (data: Uint8Array | string): Uint8Array =>
  typeof data === "string" ? new TextEncoder().encode(data) : data;

const readFailure = (log: string[]): string =>
  log.findLast((line) => /error|invalid|not supported|failed/i.test(line))?.trim() ||
  "FFmpeg 处理失败";

const UNREADABLE = "无法识别这个音频文件，格式可能不受支持或文件已损坏";

const convertAudio = async (
  { fileBuffer, sourceFormat, ...settings }: ConversionMessage["data"],
  onProgress: (progress: number) => void
): Promise<ConversionReply> => {
  const { instance, source } = await loadFFmpeg();
  const input = `input.${/^[a-z0-9]{1,5}$/.test(sourceFormat) ? sourceFormat : "bin"}`;
  const { extension, mimeType } = getConvertOutput(settings.targetFormat);
  const output = `output.${extension}`;

  try {
    await instance.writeFile(input, new Uint8Array(fileBuffer));
    const audio = parseProbeLog((await runFFmpeg(instance, ["-hide_banner", "-i", input])).log);
    if (!audio) throw new Error(UNREADABLE);

    onEncodedTime = (seconds) => {
      if (audio.duration) onProgress(Math.max(0, Math.min(99, (seconds / audio.duration) * 100)));
    };
    const args = buildConvertArgs(settings, audio, input, output);
    let run = await runFFmpeg(instance, args);
    if (run.exitCode !== 0 && args.includes("0:v:0?")) {
      // 有的封面这种格式存不了：少一张图，好过整首转不成
      run = await runFFmpeg(instance, buildConvertArgs(settings, audio, input, output, false));
    }
    if (run.exitCode !== 0) throw new Error(readFailure(run.log));

    const outputBuffer = toTransferableBuffer(toBytes(await instance.readFile(output)));
    if (outputBuffer.byteLength === 0) throw new Error("没有转出任何声音");
    await instance.deleteFile(input);
    await instance.deleteFile(output);
    return { outputBuffer, outputType: mimeType, coreSource: source };
  } catch (error) {
    // 失败过的实例内存可能已经坏了，接着用会让下一首跟着崩
    discardFFmpeg();
    throw error;
  } finally {
    onEncodedTime = null;
  }
};

const openCutSource = async (request: CutRequest) => {
  const { instance } = await loadFFmpeg();
  const extension = /^[a-z0-9]{1,5}$/.test(request.sourceFormat) ? request.sourceFormat : "bin";
  const name = `source.${extension}`;
  await instance.createDir(CUT_MOUNT);
  await instance.mount(WORKERFS, { blobs: [{ name, data: request.file }] }, CUT_MOUNT);

  const input = `${CUT_MOUNT}/${name}`;
  const source = parseProbeLog((await runFFmpeg(instance, ["-hide_banner", "-i", input])).log);
  if (!source) throw new Error(UNREADABLE);
  return { instance, input, source };
};

const closeCutSource = async () => {
  try {
    await ffmpeg?.unmount(CUT_MOUNT);
    await ffmpeg?.deleteDir(CUT_MOUNT);
  } catch {
    // Without a clean unmount the next cut could not mount its file.
    discardFFmpeg();
  }
};

const cutTrack = async (
  { instance, input, source }: { instance: FFmpeg; input: string; source: ProbedAudio },
  request: CutRequest,
  track: CutTrackRequest,
  onProgress: (progress: number) => void
): Promise<ArrayBuffer> => {
  if (source.duration !== null && track.startTime >= source.duration) {
    throw new TrackCutError("起始时间超出音频长度，CUE 可能与音频不匹配");
  }
  const expected = getExpectedDuration(track, source);
  const output = `cut.${getCutOutput(request.format).extension}`;

  try {
    onEncodedTime = (seconds) => {
      if (expected) onProgress(Math.max(0, Math.min(99, (seconds / expected) * 100)));
    };
    const { exitCode, log } = await runFFmpeg(
      instance,
      buildCutArgs(request, track, source, input, output)
    );
    onEncodedTime = null;
    if (exitCode !== 0) {
      // 不是 TrackCutError：失败过的实例要换掉，不然下一首可能跟着崩
      throw new Error(readFailure(log));
    }

    // FFmpeg also exits with 0 for damaged or too short sources, so check what was written.
    const written = parseProbeLog((await runFFmpeg(instance, ["-hide_banner", "-i", output])).log);
    if (!written?.duration) throw new TrackCutError("没有切出任何声音");
    if (expected !== null && written.duration < expected - 0.5) {
      throw new TrackCutError(
        `只切出 ${written.duration.toFixed(1)} 秒，应为 ${expected.toFixed(1)} 秒，音频可能不完整`
      );
    }

    return toTransferableBuffer(toBytes(await instance.readFile(output)));
  } finally {
    onEncodedTime = null;
    await instance.deleteFile(output).catch(() => undefined);
  }
};

const cutTracks = async (request: CutRequest) => {
  const report = (index: number, track: CutTrackUpdate) => {
    const done = (index + (track.progress ?? 100) / 100) / request.tracks.length;
    self.postMessage(
      { type: "progress", data: { progress: done * 100, track } },
      track.outputBuffer ? [track.outputBuffer] : []
    );
  };

  let session: Awaited<ReturnType<typeof openCutSource>> | null = null;
  try {
    session = await openCutSource(request);
    for (const [index, track] of request.tracks.entries()) {
      const { trackNumber } = track;
      const onProgress = (progress: number) =>
        report(index, { trackNumber, status: "cutting", progress });
      try {
        onProgress(0);
        session ??= await openCutSource(request);
        const outputBuffer = await cutTrack(session, request, track, onProgress);
        report(index, { trackNumber, status: "completed", outputBuffer });
      } catch (error) {
        if (!(error instanceof TrackCutError)) {
          // The wasm instance may have aborted (e.g. out of memory): reload it for the next track.
          discardFFmpeg();
          session = null;
        }
        const message = error instanceof Error ? error.message : String(error);
        report(index, { trackNumber, status: "error", error: message });
      }
    }
  } finally {
    await closeCutSource();
  }
};

self.onmessage = async (event: MessageEvent<ConversionMessage | CutMessage>) => {
  if (event.data.type === "cut") {
    try {
      await cutTracks(event.data.data);
      self.postMessage({ type: "complete", data: { coreSource } });
    } catch (error) {
      console.error("[Track Cutting Worker Error]:", error);
      self.postMessage({
        type: "error",
        data: { error: error instanceof Error ? error.message : String(error) },
      });
    }
    return;
  }

  const { type, data } = event.data;

  if (type === "convert") {
    try {
      self.postMessage({ type: "progress", data: { progress: 0, coreSource } });

      const {
        outputBuffer,
        outputType,
        coreSource: usedCoreSource,
      } = await convertAudio(data, (progress) =>
        self.postMessage({ type: "progress", data: { progress, coreSource } })
      );

      self.postMessage({ type: "progress", data: { progress: 100, coreSource: usedCoreSource } });

      // Transfer the output back instead of structured-cloning a large buffer.
      self.postMessage(
        {
          type: "complete",
          // coreSource is part of the contract so callers can observe local vs CDN.
          data: { outputBuffer, outputType, coreSource: usedCoreSource },
        },
        [outputBuffer]
      );
    } catch (error) {
      console.error("[Conversion Worker Error]:", error);
      self.postMessage({
        type: "error",
        data: {
          error: error instanceof Error ? error.message : "Conversion failed",
          coreSource,
        },
      });
    }
  }
};

export default self as unknown as Worker;
