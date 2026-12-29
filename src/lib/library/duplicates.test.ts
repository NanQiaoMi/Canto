import { describe, expect, it } from "vitest";
import type { Song } from "@/types/song";
import { findDuplicates, qualityOf } from "./duplicates";
import { libraryFacts } from "./libraryFacts";

const song = (id: string, more: Partial<Song> = {}): Song => ({
  id,
  title: "失控",
  artist: "甲",
  duration: 200,
  source: "local",
  format: "mp3",
  ...more,
});
const bytes: Record<string, number> = { low: 3_200_000, high: 8_000_000, flac: 24_000_000 };
const bytesOf = (id: string) => bytes[id];

describe("找重复的歌", () => {
  it("音质最好的排在最前，建议留下它", () => {
    const [group] = findDuplicates(
      [song("low"), song("net", { source: "qq" }), song("flac", { format: "flac" }), song("high")],
      bytesOf
    );
    expect(group.map(({ id }) => id)).toEqual(["flac", "high", "low", "net"]);
  });

  it("长度差得多的是别的版本，歌手不同或没写歌手的也不算", () => {
    expect(findDuplicates([song("a"), song("b", { duration: 260 })], bytesOf)).toEqual([]);
    expect(findDuplicates([song("a"), song("b", { artist: "乙" })], bytesOf)).toEqual([]);
    expect(findDuplicates([song("a", { artist: "" }), song("b", { artist: "" })], bytesOf)).toEqual(
      []
    );
  });

  it("码率用大小除以时长算；网上的歌不猜", () => {
    expect(qualityOf(song("high"), bytes.high)).toEqual({ isLossless: false, kbps: 320 });
    expect(qualityOf(song("x", { source: "qq" }), undefined).isLossless).toBeNull();
    expect(qualityOf(song("x", { format: "m4a" }), 24_000_000).isLossless).toBe(true);
  });

  it("总览里的数都是数出来的", () => {
    const facts = libraryFacts(
      [song("high"), song("low"), song("n", { title: "别的", source: "netease" })],
      bytesOf,
      () => false
    );
    expect(facts).toMatchObject({
      total: 3,
      lossy: 2,
      lossyKbps: 224,
      unknownQuality: 1,
      noCover: 3,
      noLyrics: 2,
      extraCopies: 1,
      sources: [
        ["导入的文件", 2],
        ["网易云", 1],
      ],
    });
  });
});
