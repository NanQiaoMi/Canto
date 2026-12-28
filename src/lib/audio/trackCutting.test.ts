import { describe, expect, it, vi } from "vitest";
import type { AudioWorkerPool } from "./workerPool";
import {
  buildCutArgs,
  buildCutFileName,
  getCutExtension,
  parseProbeLog,
  runTrackCuttingWorkerTask,
  type CutFormat,
  type CutRequest,
} from "./trackCutting";

const HI_RES_LOG = [
  "Input #0, flac, from '/cut-source/source.flac':",
  "  Duration: 01:02:03.50, start: 0.000000, bitrate: 2600 kb/s",
  "  Stream #0:0: Audio: flac, 96000 Hz, stereo, s32 (24 bit)",
];
const CD_LOG = ["Duration: 00:01:00.00,", "Stream #0:0: Audio: flac, 44100 Hz, stereo, s16"];
const track = { trackNumber: 3, title: "Song", performer: "Guest", startTime: 1.5, duration: 2 };

function argsFor(format: CutFormat, log: string[], duration = 2) {
  return buildCutArgs(
    { format, bitrate: 320, writeMetadata: true, album: "Live", totalTracks: 9 },
    { ...track, duration },
    parseProbeLog(log)!,
    "in",
    "out"
  ).join(" ");
}

describe("trackCutting", () => {
  it("reads length, rate and resolution from the FFmpeg log", () => {
    expect(parseProbeLog(HI_RES_LOG)).toEqual({
      duration: 3723.5,
      sampleRate: 96000,
      channels: "stereo",
      highResolution: true,
      dsd: false,
    });
    expect(parseProbeLog(["in: Invalid data found when processing input"])).toBeNull();
  });

  it("applies the DSD options only to DSD sources", () => {
    const options = {
      format: "wav" as const,
      bitrate: 0,
      writeMetadata: false,
      totalTracks: 1,
      dsdSampleRate: 352800,
      dither: true,
      keepSourceTags: true,
    };
    const args = (codec: string) =>
      buildCutArgs(
        options,
        track,
        parseProbeLog([`Stream #0:0: Audio: ${codec}`])!,
        "in",
        "out"
      ).join(" ");

    const dsd = args("dsd_lsbf_planar, 705600 Hz, stereo, fltp");
    expect(dsd).toContain("-map_metadata 0");
    expect(dsd).toContain("aresample=352800:osf=s32:output_sample_bits=24");
    expect(dsd).toContain("-ar 352800 -c:a pcm_s24le");
    // 源文件解码后只有 352.8 kHz 时不会被强行升到更高
    expect(args("dsd_lsbf_planar, 352800 Hz, stereo, fltp")).toContain("-ar 352800");
    expect(args("flac, 44100 Hz, stereo, s16")).not.toContain("aresample");
  });

  it("keeps lossless quality and caps lossy formats at 48 kHz", () => {
    expect(argsFor("flac", HI_RES_LOG)).toContain("-ar 96000 -c:a flac -sample_fmt s32");
    expect(argsFor("wav", HI_RES_LOG)).toContain("-ar 96000 -c:a pcm_s24le");
    expect(argsFor("wav", CD_LOG)).toContain("-ar 44100 -c:a pcm_s16le");
    expect(argsFor("mp3", HI_RES_LOG)).toContain("-ar 48000 -c:a libmp3lame -b:a 320k");
    const dsd = ["Stream #0:0: Audio: dsd_lsbf_planar, 352800 Hz, stereo, fltp, 5644 kb/s"];
    expect(argsFor("flac", dsd)).toContain("-ar 176400 -c:a flac -sample_fmt s32");
    expect(argsFor("aac", dsd)).toContain("-ar 44100 -c:a aac");
  });

  it("cuts the requested range, writes tags, and runs the last track to the end", () => {
    const args = argsFor("flac", CD_LOG);
    expect(args).toMatch(/^-ss 1\.500000 -i in -t 2\.000000 /);
    expect(args).toContain("title=Song -metadata artist=Guest -metadata album=Live");
    expect(args).toContain("track=3/9");
    expect(args).not.toContain("undefined");
    expect(argsFor("flac", CD_LOG, 0)).not.toContain("-t ");
  });

  it("applies the naming setting and removes characters Windows rejects", () => {
    expect(buildCutFileName(track, "number_title", "mp3")).toBe("03 - Song.mp3");
    expect(buildCutFileName(track, "title", "mp3")).toBe("Song.mp3");
    expect(buildCutFileName(track, "number", "mp3")).toBe("03.mp3");
    expect(buildCutFileName({ ...track, title: `AC/DC: "Why?" ...` }, "title", "wav")).toBe(
      "AC_DC_ _Why__.wav"
    );
    expect(buildCutFileName({ ...track, title: "con" }, "title", "wav")).toBe("_con.wav");
    expect(getCutExtension(new Blob([], { type: "audio/mp4" }))).toBe("m4a");
  });

  it("only reports a track as completed when it carries bytes", async () => {
    const execute = vi.fn(
      async (
        _message: unknown,
        options: { onProgress: (progress: number, data: object) => void }
      ) => {
        const send = (update: object) => options.onProgress(0, { track: update });
        send({ trackNumber: 1, status: "cutting", progress: 40 });
        send({ trackNumber: 1, status: "completed", outputBuffer: new ArrayBuffer(4) });
        send({ trackNumber: 2, status: "completed", outputBuffer: new ArrayBuffer(0) });
        send({ trackNumber: 3, status: "error", error: "坏了" });
      }
    );
    const onTrackCutting = vi.fn();
    const onTrackCompleted = vi.fn();
    const onTrackError = vi.fn();

    await runTrackCuttingWorkerTask({
      pool: { execute } as unknown as AudioWorkerPool,
      request: { format: "aac" } as CutRequest,
      onTrackCutting,
      onTrackCompleted,
      onTrackError,
    });

    expect(onTrackCutting).toHaveBeenCalledWith(1, 40);
    expect(onTrackCompleted).toHaveBeenCalledTimes(1);
    expect(onTrackCompleted.mock.calls[0][1]).toMatchObject({ size: 4, type: "audio/mp4" });
    expect(onTrackError.mock.calls).toEqual([
      [2, "没有生成文件"],
      [3, "坏了"],
    ]);
  });
});
