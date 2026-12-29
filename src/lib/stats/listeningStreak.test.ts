import { describe, expect, it } from "vitest";
import { extendStreak, readStreak } from "./listeningStreak";

const played = (...dates: string[]) => ({
  dailyPlayData: dates.map((date) => ({ date, playCount: 1 })),
});

describe("extendStreak", () => {
  it("第一次听歌记 1 天，同一天再听不变", () => {
    const first = extendStreak(null, "2026-05-20");
    expect(first).toEqual({ current: 1, best: 1, lastDate: "2026-05-20" });
    expect(extendStreak(first, "2026-05-20")).toBe(first);
  });

  it("跨月、跨年、闰年二月都接得上", () => {
    const next = (from: string, to: string) =>
      extendStreak({ current: 5, best: 5, lastDate: from }, to).current;
    expect(next("2026-04-30", "2026-05-01")).toBe(6);
    expect(next("2026-12-31", "2027-01-01")).toBe(6);
    expect(next("2028-02-28", "2028-02-29")).toBe(6);
    expect(next("2028-02-28", "2028-03-01")).toBe(1);
  });

  it("断一天就从 1 重新数，最长的那次留着", () => {
    expect(extendStreak({ current: 9, best: 9, lastDate: "2026-05-20" }, "2026-05-22")).toEqual({
      current: 1,
      best: 9,
      lastDate: "2026-05-22",
    });
  });

  it("日期退一天不变；退得更多就重新数，不会卡住", () => {
    const streak = { current: 9, best: 9, lastDate: "2026-05-20" };
    expect(extendStreak(streak, "2026-05-19")).toBe(streak);
    expect(extendStreak({ ...streak, lastDate: "2030-01-01" }, "2026-05-20")).toEqual({
      current: 1,
      best: 9,
      lastDate: "2026-05-20",
    });
  });
});

describe("readStreak", () => {
  it("旧数据没有连续天数，从每日明细推算", () => {
    expect(readStreak(played("2026-05-01", "2026-04-30", "2026-04-29", "2026-05-03"))).toEqual({
      current: 1,
      best: 3,
      lastDate: "2026-05-03",
    });
  });

  it("记过的优先于明细；没听过歌是 null", () => {
    const listeningStreak = { current: 120, best: 200, lastDate: "2026-05-20" };
    expect(readStreak({ ...played("2026-05-20"), listeningStreak })).toBe(listeningStreak);
    expect(readStreak({})).toBeNull();
    expect(readStreak({ dailyPlayData: [{ date: "2026-05-20", playCount: 0 }] })).toBeNull();
  });
});
