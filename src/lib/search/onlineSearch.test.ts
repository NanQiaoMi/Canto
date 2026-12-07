import { describe, expect, it } from "vitest";
import type { Song } from "@/types/song";
import {
  abortOnlineSearchRequest,
  applyOnlineAwareFiltersAndPage,
  beginOnlineSearchRequest,
  isCurrentOnlineSearch,
  mergeAndDeduplicateSongs,
  normalizeTrackKey,
} from "./onlineSearch";

const makeSong = (overrides: Partial<Song> & { id: string; title: string }): Song => ({
  artist: "周杰伦",
  duration: 240,
  source: "local",
  ...overrides,
});

describe("onlineSearch helpers (S1/S3/S4)", () => {
  it("normalizes track keys across case and whitespace", () => {
    expect(normalizeTrackKey(" 晴天 ", " 周杰伦 ")).toBe(normalizeTrackKey("晴天", "周杰伦"));
    expect(normalizeTrackKey("Hello (Live)", "Artist A")).toBe("hello(live)::artist a");
  });

  it("merges local and online duplicates with local winning and online attached to alternateSources (S3)", () => {
    const localSong = makeSong({ id: "loc-1", title: "晴天", artist: "周杰伦", source: "local" });
    const neteaseDup = makeSong({
      id: "ne-1",
      title: "晴天",
      artist: "周杰伦",
      source: "netease",
    });
    const qqDup = makeSong({ id: "qq-1", title: "晴天", artist: "周杰伦", source: "qq" });
    const onlineUnique = makeSong({
      id: "ne-2",
      title: "七里香",
      artist: "周杰伦",
      source: "netease",
    });

    const merged = mergeAndDeduplicateSongs([localSong], [neteaseDup, qqDup, onlineUnique]);

    expect(merged).toHaveLength(2);
    expect(merged[0].id).toBe("loc-1");
    expect(merged[0].source).toBe("local");
    expect(merged[0].alternateSources?.map((s) => s.source)).toEqual(["netease", "qq"]);
    expect(merged[1].id).toBe("ne-2");
    expect(localSong.alternateSources).toBeUndefined();
  });

  it("caps each online provider while keeping provider relevance order", () => {
    const online = [
      makeSong({ id: "n1", title: "Z-First", source: "netease" }),
      makeSong({ id: "n2", title: "A-Second", source: "netease" }),
      makeSong({ id: "n3", title: "M-Third", source: "netease" }),
      makeSong({ id: "q1", title: "QQ-First", source: "qq" }),
    ];

    const merged = mergeAndDeduplicateSongs([], online, 2);
    expect(merged.map((s) => s.id)).toEqual(["n1", "n2", "q1"]);
  });

  it("keeps online songs for English/pinyin/Traditional queries without local substring filtering (S1)", () => {
    const localMiss = makeSong({ id: "l1", title: "夜曲", artist: "周杰伦", source: "local" });
    const onlineHit1 = makeSong({ id: "n1", title: "晴天", artist: "周杰伦", source: "netease" });
    const onlineHit2 = makeSong({ id: "n2", title: "七里香", artist: "周杰伦", source: "netease" });

    const { paged, total } = applyOnlineAwareFiltersAndPage(
      [localMiss, onlineHit1, onlineHit2],
      "Jay Chou",
      "all",
      { type: "title", durationRange: null, source: "all" },
      1,
      50,
      (song, q) => (song.title.toLowerCase().includes(q) ? 100 : 0),
      (val, q) => Boolean(val && val.toLowerCase().includes(q))
    );

    expect(total).toBe(2);
    expect(paged.map((s) => s.id)).toEqual(["n1", "n2"]);
  });

  it("aborts the previous search controller when a new search begins (S4)", () => {
    const first = beginOnlineSearchRequest();
    expect(isCurrentOnlineSearch(first)).toBe(true);
    expect(first.signal.aborted).toBe(false);

    const second = beginOnlineSearchRequest();
    expect(first.signal.aborted).toBe(true);
    expect(isCurrentOnlineSearch(first)).toBe(false);
    expect(isCurrentOnlineSearch(second)).toBe(true);

    abortOnlineSearchRequest();
    expect(second.signal.aborted).toBe(true);
    expect(isCurrentOnlineSearch(second)).toBe(false);
  });
});
