import { describe, expect, it } from "vitest";
import { formatLocalDateKey, isRecommendationCacheFresh } from "./freshness";

describe("recommendation freshness", () => {
  it("formats local calendar date as YYYY-MM-DD", () => {
    const date = new Date(2026, 11, 8, 22, 30, 0);
    expect(formatLocalDateKey(date)).toBe("2026-12-08");
    expect(formatLocalDateKey(date.getTime())).toBe("2026-12-08");
    expect(formatLocalDateKey(0)).toBe("");
  });

  it("treats same local calendar day as fresh", () => {
    const morning = new Date(2026, 11, 8, 8, 0, 0);
    const night = new Date(2026, 11, 8, 23, 55, 0);

    expect(isRecommendationCacheFresh(morning.getTime(), "2026-12-08", night)).toBe(true);
    expect(isRecommendationCacheFresh(morning.getTime(), undefined, night)).toBe(true);
  });

  it("invalidates cache across midnight calendar-day boundary", () => {
    const lateYesterday = new Date(2026, 11, 8, 23, 50, 0);
    const earlyToday = new Date(2026, 11, 9, 0, 5, 0);

    expect(isRecommendationCacheFresh(lateYesterday.getTime(), "2026-12-08", earlyToday)).toBe(
      false
    );
    expect(isRecommendationCacheFresh(lateYesterday.getTime(), undefined, earlyToday)).toBe(false);
  });

  it("returns false when no generation timestamp or date exists", () => {
    expect(isRecommendationCacheFresh(0, "", new Date(2026, 11, 8, 12, 0, 0))).toBe(false);
  });
});
