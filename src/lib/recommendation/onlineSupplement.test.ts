import { describe, expect, it, vi } from "vitest";
import type { Song } from "@/types/song";
import {
  MIN_LOCAL_RECOMMENDATION_CANDIDATES,
  buildOnlineSupplementSeeds,
  fetchOnlineSupplementCandidates,
  getRecommendationSourceLabel,
  isOnlineRecommendationSong,
} from "./onlineSupplement";

function makeLocalSong(index: number, overrides: Partial<Song> = {}): Song {
  return {
    id: `local-${index}`,
    title: `Local Song ${index}`,
    artist: index % 2 === 0 ? "Artist Alpha" : "Artist Beta",
    album: `Album ${index}`,
    duration: 210,
    source: "local",
    ...overrides,
  };
}

describe("onlineSupplement", () => {
  it("labels online sources and returns null for local songs", () => {
    expect(getRecommendationSourceLabel("netease")).toBe("网易云");
    expect(getRecommendationSourceLabel("qq")).toBe("QQ 音乐");
    expect(getRecommendationSourceLabel("kugou")).toBe("酷狗");
    expect(getRecommendationSourceLabel("local")).toBeNull();
    expect(getRecommendationSourceLabel("upload")).toBeNull();
    expect(getRecommendationSourceLabel("recommendation")).toBeNull();

    expect(isOnlineRecommendationSong({ source: "netease" })).toBe(true);
    expect(isOnlineRecommendationSong({ source: "local" })).toBe(false);
  });

  it("builds artist and album seeds from listening preferences and local library", () => {
    const localSongs = [
      makeLocalSong(1, { artist: "周杰伦", album: "叶惠美" }),
      makeLocalSong(2, { artist: "林俊杰", album: "江南" }),
    ];
    const seeds = buildOnlineSupplementSeeds({
      localSongs,
      topArtists: ["周杰伦", "陈奕迅"],
      recentSongs: [localSongs[0]],
    });

    expect(seeds.length).toBeGreaterThan(0);
    expect(seeds.some((s) => s.kind === "artist" && s.label === "周杰伦")).toBe(true);
    expect(seeds.some((s) => s.kind === "album" && s.label === "叶惠美")).toBe(true);
  });

  it("supplements online candidates when local songs < 20 and enabled", async () => {
    const localSongs = [makeLocalSong(1, { title: "晴天", artist: "周杰伦", album: "叶惠美" })];
    const searchOnline = vi.fn().mockResolvedValue({
      all: [
        // Duplicate of local song (should be skipped)
        {
          id: "wy-dup",
          title: "晴天",
          artist: "周杰伦",
          album: "叶惠美",
          duration: 269,
          source: "netease",
        },
        // Valid online candidate
        {
          id: "wy-1",
          title: "以父之名",
          artist: "周杰伦",
          album: "叶惠美",
          duration: 342,
          source: "netease",
        },
        // Another valid online candidate from QQ
        {
          id: "qq-1",
          title: "东风破",
          artist: "周杰伦",
          album: "叶惠美",
          duration: 315,
          source: "qq",
        },
      ],
    });

    const candidates = await fetchOnlineSupplementCandidates({
      localSongs,
      topArtists: ["周杰伦"],
      enabled: true,
      searchOnline,
    });

    expect(searchOnline).toHaveBeenCalled();
    expect(candidates.map((c) => c.song.id)).toEqual(["wy-1", "qq-1"]);
    expect(candidates[0].sourceLabel).toBe("网易云");
    expect(candidates[1].sourceLabel).toBe("QQ 音乐");
    expect(candidates[0].reasonLabel).toMatch(/^也是 .+ 的歌$/);
  });

  it("does not query online sources when disabled by toggle", async () => {
    const searchOnline = vi.fn();
    const candidates = await fetchOnlineSupplementCandidates({
      localSongs: [makeLocalSong(1)],
      topArtists: ["Artist Alpha"],
      enabled: false,
      searchOnline,
    });

    expect(candidates).toEqual([]);
    expect(searchOnline).not.toHaveBeenCalled();
  });

  it("does not query online sources when local library has >= 20 songs", async () => {
    const searchOnline = vi.fn();
    const localSongs = Array.from({ length: MIN_LOCAL_RECOMMENDATION_CANDIDATES }, (_, idx) =>
      makeLocalSong(idx + 1)
    );
    const candidates = await fetchOnlineSupplementCandidates({
      localSongs,
      topArtists: ["Artist Alpha"],
      enabled: true,
      searchOnline,
    });

    expect(candidates).toEqual([]);
    expect(searchOnline).not.toHaveBeenCalled();
  });
});
