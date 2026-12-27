import { describe, expect, it } from "vitest";
import { decodeCUE, generateTrackList, parseCUEFile, validateCUEFile } from "./cueParser";

const SHEET = `PERFORMER "Band"
TITLE "Live"
FILE "live album.flac" WAVE
  TRACK 01 AUDIO
    TITLE "One"
    INDEX 01 00:00:00
  TRACK 02 AUDIO
    title Two Words
    PERFORMER "Guest"
    INDEX 00 02:58:00
    INDEX 01 03:00:15
`;

const bufferOf = (bytes: number[]) => new Uint8Array(bytes).buffer;

describe("cueParser", () => {
  it("starts tracks at INDEX 01 and leaves the pregap with the previous track", () => {
    const tracks = generateTrackList(parseCUEFile(SHEET)!);

    expect(tracks).toEqual([
      { trackNumber: 1, title: "One", performer: "Band", startTime: 0, duration: 180.2 },
      // 最后一轨到音频结尾，不再假定 3 分钟
      { trackNumber: 2, title: "Two Words", performer: "Guest", startTime: 180.2, duration: 0 },
    ]);
    expect(parseCUEFile(SHEET)?.file).toBe("live album.flac");
  });

  it("reads GBK, UTF-8 with BOM and UTF-16 sheets", () => {
    // "周杰伦" in GBK
    expect(decodeCUE(bufferOf([0xd6, 0xdc, 0xbd, 0xdc, 0xc2, 0xd7]))).toBe("周杰伦");
    const utf8 = decodeCUE(new TextEncoder().encode(`\uFEFFTITLE "晴天"`).buffer as ArrayBuffer);
    expect(parseCUEFile(utf8)?.title).toBe("晴天");
    expect(decodeCUE(bufferOf([0xff, 0xfe, 0x74, 0x66]))).toContain("晴");
  });

  it("rejects sheets it cannot cut correctly", () => {
    expect(validateCUEFile(SHEET)).toEqual({ valid: true });
    expect(validateCUEFile("").error).toBe("文件是空的");
    expect(validateCUEFile(SHEET + `FILE "disc2.flac" WAVE\n`).error).toContain("多个音频文件");
    expect(validateCUEFile(SHEET.replace("03:00:15", "00:00:00")).error).toContain("第 2 轨");
    expect(validateCUEFile(`TRACK 01 AUDIO\nTITLE "x"`).error).toBe("第 1 轨没有起始时间");
  });
});
