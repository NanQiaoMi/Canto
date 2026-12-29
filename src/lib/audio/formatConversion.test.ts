import { describe, expect, it } from "vitest";
import {
  buildConvertArgs,
  describeSizeChange,
  describeTimeLeft,
  estimateConvertedBytes,
  type ConvertSettings,
} from "./formatConversion";

const settings: ConvertSettings = {
  targetFormat: "mp3",
  bitrate: 320,
  sampleRate: 44100,
  channels: 2,
  preserveMetadata: true,
};
const source = {
  duration: 10,
  sampleRate: 44100,
  channels: "stereo",
  highResolution: false,
  dsd: false,
};
const args = (change: Partial<ConvertSettings>, highResolution = false) =>
  buildConvertArgs({ ...settings, ...change }, { ...source, highResolution }, "in", "out").join(
    " "
  );

describe("buildConvertArgs", () => {
  it("copies the cover only into formats that can hold a picture", () => {
    for (const format of ["mp3", "flac", "aac"]) {
      expect(args({ targetFormat: format })).toContain("-map 0:v:0? -c:v copy");
    }
    for (const format of ["ogg", "wav"]) {
      expect(args({ targetFormat: format })).not.toContain("0:v");
    }
  });

  it("drops tags and cover when they should not be kept", () => {
    const line = args({ preserveMetadata: false });
    expect(line).toContain("-map_metadata -1");
    expect(line).not.toContain("0:v");
  });

  it("stays inside what each encoder accepts", () => {
    expect(args({ sampleRate: 96000 })).toContain("-ar 48000");
    expect(args({ targetFormat: "flac", sampleRate: 96000 })).toContain("-ar 96000");
    expect(args({ targetFormat: "ogg", channels: 1 })).toContain("-b:a 192k");
    expect(args({ targetFormat: "ogg" })).toContain("-b:a 320k");
  });

  it("keeps 24 bit only when the source has it", () => {
    expect(args({ targetFormat: "flac" })).toContain("-sample_fmt s16");
    expect(args({ targetFormat: "flac" }, true)).toContain("-sample_fmt s32");
  });
});

describe("size and time estimates", () => {
  it("estimates from bitrate or sample rate", () => {
    expect(estimateConvertedBytes(settings, 100)).toBe(4_000_000);
    expect(estimateConvertedBytes({ ...settings, targetFormat: "wav" }, 1)).toBe(176400);
    expect(estimateConvertedBytes({ ...settings, targetFormat: "flac" }, 1)).toBeLessThan(176400);
  });

  it("says how the size changes", () => {
    expect(describeSizeChange(100, 22)).toBe("大约小 78%");
    expect(describeSizeChange(100, 101)).toBe("大小差不多");
    expect(describeSizeChange(100, 140)).toBe("大约大 40%");
    expect(describeSizeChange(100, 410)).toBe("大约是原来的 4 倍");
  });

  it("rounds the time left", () => {
    expect(describeTimeLeft(2)).toBe("马上就好");
    expect(describeTimeLeft(12)).toBe("大约还要 15 秒");
    expect(describeTimeLeft(100)).toBe("大约还要 2 分钟");
  });
});
