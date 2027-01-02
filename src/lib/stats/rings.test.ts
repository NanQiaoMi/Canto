import { describe, expect, it } from "vitest";
import { buildRings, ringAt } from "./rings";

const day = (date: string, minutes: number) => ({
  date,
  playCount: minutes > 0 ? 1 : 0,
  listenTime: minutes * 60,
});

describe("年轮", () => {
  it("一圈一天，越往外越近；听得越多线越密，没听歌是空圈", () => {
    const rings = buildRings([
      day("2026-12-25", 60),
      day("2026-12-26", 0),
      day("2026-12-27", 5),
      day("2026-12-28", 60),
    ]);
    const density = rings.map((ring) => ring.lines / ring.radius);
    expect(rings.map((ring) => ring.radius)).toEqual(
      [...rings.map((ring) => ring.radius)].sort((a, b) => a - b)
    );
    expect(rings[1].lines).toBe(0);
    expect(density[3]).toBeGreaterThan(density[2] * 2);
    // 听得一样多的两天，里圈和外圈一样密
    expect(density[0]).toBeCloseTo(density[3], 1);
  });

  it("点在哪一圈就是哪一天；点在中间或外面算最近的一圈", () => {
    const rings = buildRings(Array.from({ length: 30 }, () => day("2026-12-28", 1)));
    rings.forEach((ring, index) => expect(ringAt(ring.radius, 30)).toBe(index));
    expect(ringAt(0, 30)).toBe(0);
    expect(ringAt(900, 30)).toBe(29);
  });
});
