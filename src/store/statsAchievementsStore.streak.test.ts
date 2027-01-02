import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Song } from "@/types/song";
import { DEFAULT_STATS } from "./statsAchievements/defaults";
import { buildStatsCandidates } from "./statsAchievements/statsHelpers";
import { useStatsAchievementsStore } from "./statsAchievementsStore";

const KEY = "stats-achievements-store-v4";
const song: Song = {
  id: "a",
  title: "歌",
  artist: "歌手",
  cover: "",
  duration: 200,
  source: "local",
};

const store = () => useStatsAchievementsStore.getState();
const award = (days: number) => store().achievements.find((a) => a.id === `streak-${days}`)!;
const listenOn = (year: number, month: number, day: number, hour = 12) => {
  vi.setSystemTime(new Date(year, month - 1, day, hour));
  store().recordPlay(song, 60, false, false);
};

/** 升级前存下的数据：没有 listeningStreak。 */
const saveOldData = (dates: string[], unlocked: string[] = []) =>
  localStorage.setItem(
    KEY,
    JSON.stringify({
      state: {
        listeningStats: {
          ...DEFAULT_STATS,
          totalPlayCount: dates.length,
          dailyPlayData: dates.map((date) => ({ date, playCount: 1, listenTime: 60 })),
        },
        achievements: store().achievements.map((a) =>
          unlocked.includes(a.id) ? { ...a, unlocked: true, unlockedAt: 1, progress: a.total } : a
        ),
      },
      version: 0,
    })
  );

describe("连续听歌成就", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    store().resetStats();
    store().resetAchievements();
  });
  afterEach(() => vi.useRealTimers());

  it("中间断一天不算连续", () => {
    listenOn(2026, 5, 1);
    listenOn(2026, 5, 2);
    listenOn(2026, 5, 4);
    expect(store().listeningStats.dailyPlayData).toHaveLength(3);
    expect(award(3)).toMatchObject({ unlocked: false, progress: 1 });

    listenOn(2026, 5, 5);
    listenOn(2026, 5, 6);
    expect(award(3).unlocked).toBe(true);
  });

  it("跨月照样连续，一天听很多次只算一天", () => {
    listenOn(2026, 4, 30, 23);
    listenOn(2026, 5, 1, 0);
    listenOn(2026, 5, 1, 20);
    expect(award(3)).toMatchObject({ unlocked: false, progress: 2 });
    listenOn(2026, 5, 2);
    expect(award(3).unlocked).toBe(true);
  });

  it("明细只留 90 天，100 天和 365 天的成就也拿得到", () => {
    for (let day = 1; day <= 99; day += 1) listenOn(2026, 1, day);
    expect(award(100)).toMatchObject({ unlocked: false, progress: 99 });
    listenOn(2026, 1, 100);
    expect(award(100).unlocked).toBe(true);
    for (let day = 101; day <= 365; day += 1) listenOn(2026, 1, day);
    expect(award(365).unlocked).toBe(true);
    expect(award(1000).progress).toBe(365);
    expect(store().listeningStats.dailyPlayData).toHaveLength(90);
  });

  it("旧数据照常读取，接着原来的天数往下数，拿到过的成就保留", async () => {
    saveOldData(["2026-05-01", "2026-05-10", "2026-05-11"], ["streak-7"]);
    await useStatsAchievementsStore.persist.rehydrate();
    expect(store().listeningStats.totalPlayCount).toBe(3);

    listenOn(2026, 5, 12);
    expect(award(3).unlocked).toBe(true);
    expect(award(7)).toMatchObject({ unlocked: true, unlockedAt: 1 });
    expect(award(14)).toMatchObject({ unlocked: false, progress: 3 });
    expect(JSON.parse(localStorage.getItem(KEY)!).state.listeningStats.listeningStreak).toEqual({
      current: 3,
      best: 3,
      lastDate: "2026-05-12",
    });
  });

  it("存储空间不够、明细被裁掉时，连续天数还在", () => {
    const listeningStreak = { current: 120, best: 200, lastDate: "2026-05-20" };
    const candidates = [
      ...buildStatsCandidates({
        state: { listeningStats: { ...DEFAULT_STATS, listeningStreak } },
      }),
    ];
    expect(candidates).toHaveLength(4);
    for (const { value } of candidates) {
      expect(JSON.parse(value as string).state.listeningStats.listeningStreak).toEqual(
        listeningStreak
      );
    }
  });
});
