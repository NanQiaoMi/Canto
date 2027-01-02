import { describe, expect, it } from "vitest";
import {
  MAX_MINUTES,
  minutesAt,
  readMinutes,
  RING_COUNT,
  ringRadius,
  ringShares,
} from "./sleepRings";

describe("睡眠定时的唱片", () => {
  it("一圈 5 分钟，不满一圈的只剩一段", () => {
    const shares = ringShares(12.5 * 60);
    expect(shares.slice(0, 4)).toEqual([1, 1, 0.5, 0]);
    expect(ringShares(0).every((share) => share === 0)).toBe(true);
    expect(ringShares(999 * 60).every((share) => share === 1)).toBe(true);
  });

  it("点在哪一圈，就是那一圈的分钟数；点中心和点到外面都有着落", () => {
    for (let index = 0; index < RING_COUNT; index += 1) {
      expect(minutesAt(ringRadius(index) / 50)).toBe((index + 1) * 5);
    }
    expect(minutesAt(0)).toBe(5);
    expect(minutesAt(1.4)).toBe(MAX_MINUTES);
  });

  it("填的数取整，空的和不是数的不算", () => {
    expect(readMinutes("37")).toBe(37);
    expect(readMinutes("12.6")).toBe(13);
    expect([readMinutes(""), readMinutes("0"), readMinutes("半小时")]).toEqual([null, null, null]);
  });
});
