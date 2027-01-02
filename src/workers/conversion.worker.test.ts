import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ffmpegMock = vi.hoisted(() => ({
  on: vi.fn(),
  load: vi.fn(async () => undefined),
  writeFile: vi.fn(async () => undefined),
  exec: vi.fn(async () => 0),
  readFile: vi.fn(async () => new Uint8Array([7, 8])),
  deleteFile: vi.fn(async () => undefined),
  createDir: vi.fn(async () => true),
  deleteDir: vi.fn(async () => true),
  mount: vi.fn(async () => true),
  unmount: vi.fn(async () => true),
  terminate: vi.fn(),
}));

vi.mock("@ffmpeg/ffmpeg", () => ({
  FFmpeg: class {
    on = ffmpegMock.on;
    load = ffmpegMock.load;
    writeFile = ffmpegMock.writeFile;
    exec = ffmpegMock.exec;
    readFile = ffmpegMock.readFile;
    deleteFile = ffmpegMock.deleteFile;
    createDir = ffmpegMock.createDir;
    deleteDir = ffmpegMock.deleteDir;
    mount = ffmpegMock.mount;
    unmount = ffmpegMock.unmount;
    terminate = ffmpegMock.terminate;
  },
}));

type FetchReply = { ok: boolean; status?: number };
type FetchHandler = (url: string, method: string) => FetchReply | Promise<FetchReply>;

function stubFetch(handler: FetchHandler) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const reply = await handler(String(input), init?.method ?? "GET");
    return reply.ok
      ? new Response(new Uint8Array([1, 2]), { status: 200 })
      : new Response(null, { status: reply.status ?? 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

type ExecArgs = [args: string[]];

const emitLog = (message: string) =>
  ffmpegMock.on.mock.calls
    .filter(([type]) => type === "log")
    .forEach(([, listener]) => listener({ message }));

/** 像真的核心一样先报出音频信息；`exitCodes` 是之后每次转换的结果 */
function fakeConversion(...exitCodes: number[]) {
  const runs: string[][] = [];
  (ffmpegMock.exec as unknown as ReturnType<typeof vi.fn>).mockImplementation(
    async (...[args]: ExecArgs) => {
      if (args[0] === "-hide_banner") {
        emitLog("  Duration: 00:00:10.00, start: 0.000000");
        emitLog("  Stream #0:0: Audio: mp3, 44100 Hz, stereo, fltp, 320 kb/s");
        return 1;
      }
      runs.push(args);
      const exitCode = exitCodes.shift() ?? 0;
      if (exitCode) emitLog("Error initializing output stream");
      return exitCode;
    }
  );
  return runs;
}

async function loadWorker() {
  return import("./conversion.worker");
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  if (typeof URL.createObjectURL !== "function") {
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: vi.fn(() => "blob:mock"),
    });
  }
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("conversion worker FFmpeg core selection", () => {
  it("prefers the same-origin /ffmpeg-core assets", async () => {
    const fetchMock = stubFetch(() => ({ ok: true }));
    const worker = await loadWorker();

    await expect(worker.resolveFFmpegCoreSource()).resolves.toEqual({
      baseURL: "/ffmpeg-core",
      source: "local",
    });
    expect(fetchMock).toHaveBeenNthCalledWith(1, "/ffmpeg-core/ffmpeg-core.js", {
      method: "HEAD",
    });
    expect(fetchMock).toHaveBeenNthCalledWith(2, "/ffmpeg-core/ffmpeg-core.wasm", {
      method: "HEAD",
    });
    expect(console.warn).not.toHaveBeenCalled();
  });

  it("falls back to the pinned unpkg core when a local asset is missing", async () => {
    stubFetch((url) => ({ ok: !url.endsWith(".wasm") }));
    const worker = await loadWorker();

    await expect(worker.resolveFFmpegCoreSource()).resolves.toEqual({
      baseURL: "https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd",
      source: "cdn",
    });
    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining("self-hosted FFmpeg core missing")
    );
  });

  it("falls back when the presence check cannot reach the origin (offline)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      })
    );
    const worker = await loadWorker();

    await expect(worker.resolveFFmpegCoreSource()).resolves.toMatchObject({ source: "cdn" });
  });

  it("reports the core source in progress and complete messages", async () => {
    stubFetch(() => ({ ok: true }));
    fakeConversion();
    const postMessage = vi.fn();
    vi.stubGlobal("postMessage", postMessage);
    const worker = await loadWorker();
    const onmessage = (
      self as unknown as { onmessage: ((event: MessageEvent) => Promise<void>) | null }
    ).onmessage;

    await onmessage?.({
      data: {
        type: "convert",
        data: {
          fileBuffer: new Uint8Array([1, 2]).buffer,
          sourceFormat: "mp3",
          targetFormat: "flac",
          bitrate: 320,
          sampleRate: 44100,
          channels: 2,
          preserveMetadata: true,
        },
      },
    } as MessageEvent);

    const complete = postMessage.mock.calls.find(([message]) => message.type === "complete");
    expect(complete).toBeDefined();
    expect(complete?.[0].data.coreSource).toBe("local");
    expect(complete?.[0].data.outputType).toBe("audio/flac");
    expect(complete?.[1]).toEqual([complete?.[0].data.outputBuffer]);
    expect(ffmpegMock.load).toHaveBeenCalledTimes(1);

    const progress = postMessage.mock.calls.filter(([message]) => message.type === "progress");
    expect(progress.at(-1)?.[0].data).toMatchObject({ progress: 100, coreSource: "local" });
    expect(worker.LOCAL_FFMPEG_CORE_BASE_URL).toBe("/ffmpeg-core");
  });
});

describe("conversion worker converting one song", () => {
  const convert = async () => {
    stubFetch(() => ({ ok: true }));
    const postMessage = vi.fn();
    vi.stubGlobal("postMessage", postMessage);
    await loadWorker();
    await (self as unknown as { onmessage: (event: unknown) => Promise<void> }).onmessage({
      data: {
        type: "convert",
        data: {
          fileBuffer: new Uint8Array([1, 2]).buffer,
          sourceFormat: "mp3",
          targetFormat: "mp3",
          bitrate: 320,
          sampleRate: 44100,
          channels: 2,
          preserveMetadata: true,
        },
      },
    });
    return postMessage.mock.calls.at(-1)?.[0];
  };
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => ffmpegMock.exec.mockReset().mockResolvedValue(0));

  it("converts without the cover when the cover cannot be stored", async () => {
    const runs = fakeConversion(1, 0);
    expect((await convert()).type).toBe("complete");
    expect(runs.map((args) => args.includes("0:v:0?"))).toEqual([true, false]);
  });

  it("says why it failed and drops the FFmpeg instance", async () => {
    fakeConversion(1, 1);
    const reply = await convert();
    expect(reply).toMatchObject({
      type: "error",
      data: { error: "Error initializing output stream" },
    });
    expect(ffmpegMock.terminate).toHaveBeenCalledTimes(1);
  });
});

describe("conversion worker track cutting", () => {
  /** `cut` decides what one cutting run does: seconds written, an exit code, or a wasm abort. */
  async function runCut(cut: (start: number) => { seconds?: number; exitCode?: number }) {
    stubFetch(() => ({ ok: true }));
    const postMessage = vi.fn();
    vi.stubGlobal("postMessage", postMessage);
    let written = 0;
    const describeAudio = (seconds: number) => {
      emitLog(`  Duration: 00:00:${seconds.toFixed(2).padStart(5, "0")}, start: 0.000000`);
      emitLog("  Stream #0:0: Audio: flac, 44100 Hz, stereo, s16");
    };
    (ffmpegMock.exec as unknown as ReturnType<typeof vi.fn>).mockImplementation(
      async (...[args]: ExecArgs) => {
        if (args[0] === "-hide_banner") {
          describeAudio(String(args.at(-1)).startsWith("/cut-source") ? 30 : written);
          return 1;
        }
        const result = cut(Number(args[1]));
        written = result.seconds ?? 0;
        if (result.exitCode) emitLog("Error while decoding stream");
        return result.exitCode ?? 0;
      }
    );
    await loadWorker();
    const track = (trackNumber: number, startTime: number, duration: number) => ({
      trackNumber,
      title: "t",
      performer: "p",
      startTime,
      duration,
    });
    await (self as unknown as { onmessage: (event: { data: unknown }) => Promise<void> }).onmessage(
      {
        data: {
          type: "cut",
          data: {
            file: new Blob(["album"]),
            sourceFormat: "flac",
            tracks: [track(1, 0, 10), track(2, 10, 10), track(3, 20, 0)],
            format: "flac",
            bitrate: 320,
            writeMetadata: false,
            totalTracks: 3,
          },
        },
      }
    );
    const messages = postMessage.mock.calls.map(([message]) => message);
    return {
      last: messages.at(-1),
      results: messages
        .map((message) => message.data.track)
        .filter((item) => item && item.status !== "cutting")
        .map((item) => [item.trackNumber, item.status, item.error]),
    };
  }

  beforeEach(() => vi.spyOn(console, "log").mockImplementation(() => undefined));
  afterEach(() => ffmpegMock.exec.mockReset().mockResolvedValue(0));

  it("mounts the album instead of copying it and returns every track", async () => {
    const { last, results } = await runCut(() => ({ seconds: 10 }));

    expect(results).toEqual([
      [1, "completed", undefined],
      [2, "completed", undefined],
      [3, "completed", undefined],
    ]);
    expect(last.type).toBe("complete");
    expect(ffmpegMock.mount).toHaveBeenCalledTimes(1);
    expect(ffmpegMock.writeFile).not.toHaveBeenCalled();
    expect(ffmpegMock.unmount).toHaveBeenCalledTimes(1);
  });

  it("reports failed or truncated tracks without stopping the others", async () => {
    const { last, results } = await runCut((start) =>
      start === 0 ? { exitCode: 1 } : { seconds: start === 10 ? 4 : 10 }
    );

    expect(results).toEqual([
      [1, "error", "Error while decoding stream"],
      [2, "error", expect.stringContaining("只切出 4.0 秒，应为 10.0 秒")],
      [3, "completed", undefined],
    ]);
    expect(last.type).toBe("complete");
  });

  it("reloads FFmpeg after a crash so the next track can still be cut", async () => {
    const { results } = await runCut((start) => {
      if (start === 0) throw new Error("memory access out of bounds");
      return { seconds: 10 };
    });

    expect(results.map(([, status]) => status)).toEqual(["error", "completed", "completed"]);
    expect(ffmpegMock.terminate).toHaveBeenCalledTimes(1);
    expect(ffmpegMock.load).toHaveBeenCalledTimes(2);
  });
});
