import { describe, expect, it } from "vitest";
import { describeSongQuality, type SongWithSourceInfo } from "./describeSongQuality";

const song = (extra: Partial<SongWithSourceInfo>): SongWithSourceInfo => ({
  id: "1",
  title: "T",
  artist: "A",
  duration: 60,
  source: "local",
  ...extra,
});

describe("describeSongQuality", () => {
  it("claims nothing without a song or metadata", () => {
    expect(describeSongQuality(null)).toEqual([]);
    expect(describeSongQuality(song({}))).toEqual(["本地文件"]);
  });

  it("does not label ordinary files as Hi-Res", () => {
    expect(describeSongQuality(song({ format: "wav" }))).toEqual(["无损", "WAV", "本地文件"]);
    expect(describeSongQuality(song({ format: "mp3" }))).toEqual(["MP3", "本地文件"]);
  });

  it("shows only the specs the song carries", () => {
    expect(
      describeSongQuality(
        song({ format: "flac", sampleRate: 96000, quality: "hires", source: "qq" })
      )
    ).toEqual(["Hi-Res", "FLAC 96kHz", "qq"]);
    expect(describeSongQuality(song({ format: "mp3", bitRate: 320000 }))[0]).toBe("MP3 320kbps");
    expect(describeSongQuality(song({ format: "mp3", bitRate: 320 }))[0]).toBe("MP3 320kbps");
  });
});
