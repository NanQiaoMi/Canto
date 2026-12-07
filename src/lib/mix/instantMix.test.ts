import { describe, expect, it } from "vitest";
import type { Song } from "@/types/song";
import { buildInstantMix, pickWeightedSongs, weightSongsForInstantMix } from "./instantMix";

const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_800_000_000_000;

function song(id: string, artist = `artist-${id}`): Song {
  return { id, title: id, artist, duration: 180, source: "local" };
}

function lookup(counts: Record<string, number>, lastPlayed: Record<string, number> = {}) {
  return {
    getPlayCount: (id: string) => counts[id] ?? 0,
    getLastPlayedAt: (id: string) => lastPlayed[id] ?? null,
  };
}

describe("weightSongsForInstantMix", () => {
  it("favours never-played and long-unplayed songs over songs played today", () => {
    const weighted = weightSongsForInstantMix(
      [song("today"), song("never"), song("stale")],
      lookup({ today: 3, stale: 3 }, { today: NOW - DAY / 2, stale: NOW - 40 * DAY }),
      NOW
    );
    const byId = Object.fromEntries(weighted.map((item) => [item.song.id, item.weight]));

    expect(byId.never).toBe(3);
    expect(byId.stale).toBeCloseTo(2.5 * 1.5);
    expect(byId.today).toBeCloseTo(0.3 * 1.5);
    expect(weighted.map((item) => item.song.id)).toEqual(["stale", "never", "today"]);
  });

  it("decays repeated artists", () => {
    const weighted = weightSongsForInstantMix(
      [song("a", "same"), song("b", "same"), song("c", "same")],
      lookup({}),
      NOW
    );
    expect(weighted.map((item) => item.weight)).toEqual([3, 3 * 0.7, 3 * 0.7 * 0.7]);
  });
});

describe("pickWeightedSongs", () => {
  it("samples without replacement and never exceeds the pool", () => {
    const pool = [song("a"), song("b"), song("c")].map((s) => ({ song: s, weight: 1 }));
    const picked = pickWeightedSongs(pool, 10, () => 0.5);
    expect(picked).toHaveLength(3);
    expect(new Set(picked.map((s) => s.id)).size).toBe(3);
    expect(pool.every((item) => item.weight === 1)).toBe(true);
  });

  it("still picks a song when floating point leaves a remainder", () => {
    const pool = [{ song: song("only"), weight: 0.1 }];
    expect(pickWeightedSongs(pool, 1, () => 0.9999999999)).toEqual([song("only")]);
  });
});

describe("buildInstantMix", () => {
  it("returns an empty list for an empty library or non-positive count", () => {
    expect(buildInstantMix([], 10, lookup({}))).toEqual([]);
    expect(buildInstantMix([song("a")], 0, lookup({}))).toEqual([]);
  });

  it("clamps the count to the library size", () => {
    const songs = [song("a"), song("b")];
    expect(buildInstantMix(songs, 20, lookup({}), { now: NOW, random: () => 0 })).toHaveLength(2);
  });
});
