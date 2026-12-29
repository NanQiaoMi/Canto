import { describe, expect, it } from "vitest";
import { DEFAULT_ACHIEVEMENTS } from "@/store/statsAchievements/defaults";
import { awardNumber, awardPath } from "./award";

describe("成就的刻纹", () => {
  it("每一枚都画得出来，并且留在片心和边缘之间", () => {
    for (const award of DEFAULT_ACHIEVEMENTS) {
      const path = awardPath(award);
      expect(path, award.id).toMatch(/^M/);
      expect(path, award.id).not.toMatch(/NaN|undefined/);
      if (path.includes("A")) continue;
      for (const [, x, y] of path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)) {
        const distance = Math.hypot(Number(x) - 50, Number(y) - 50);
        expect(distance, award.id).toBeGreaterThan(25);
        expect(distance, award.id).toBeLessThan(45);
      }
    }
  });

  it("同一类越难刻得越密，不同类花样不同", () => {
    const of = (conditionType: string, difficulty: string) =>
      awardPath({ conditionType, difficulty, total: 1 });
    for (const type of ["plays", "songs", "artists", "albums", "time", "streak"]) {
      expect(of(type, "platinum").length).toBeGreaterThan(of(type, "bronze").length);
    }
    const types = ["plays", "songs", "artists", "albums", "time", "streak", "quality", "special"];
    expect(new Set(types.map((type) => of(type, "gold"))).size).toBe(types.length);
  });

  it("片心写短数字，时长按小时", () => {
    const number = (conditionType: string, total: number) =>
      awardNumber({ conditionType, difficulty: "gold", total });
    expect(number("plays", 500)).toBe("500");
    expect(number("songs", 2000)).toBe("2千");
    expect(number("plays", 100000)).toBe("10万");
    expect(number("time", 36000)).toBe("10");
    expect(number("special", 1)).toBe("");
  });
});
