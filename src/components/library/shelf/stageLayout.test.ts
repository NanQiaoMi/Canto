import { describe, expect, it } from "vitest";
import { stageLayout, titleUnits } from "./stageLayout";

describe("展台的尺寸", () => {
  it("宽屏：展台下面至少露出一整层架子", () => {
    for (const [width, height] of [
      [1000, 1200],
      [1024, 700],
      [1024, 600],
      [1280, 585],
      [1280, 660],
      [1400, 900],
      [1920, 1080],
      [2560, 1440],
    ]) {
      const { isNarrow, isShort, isOneLine, stage, spine } = stageLayout(width, height);
      expect(isNarrow).toBe(false);
      // 架子的上下留白和板子约 72
      const heading = isOneLine ? 70 : isShort ? 104 : 130;
      expect(heading + stage + spine + 72).toBeLessThanOrEqual(height);
      expect(stage).toBeGreaterThan(230);
    }
  });

  it("窄屏和矮屏把展台放到架子下面，曲目一列", () => {
    expect(stageLayout(390, 844)).toMatchObject({ isNarrow: true, columns: 1 });
    expect(stageLayout(1200, 500).isNarrow).toBe(true);
    expect(stageLayout(1400, 900).columns).toBe(2);
    expect(stageLayout(1024, 768).columns).toBe(1);
  });

  it("屏幕越大，展台越高", () => {
    expect(stageLayout(2560, 1440).stage).toBeGreaterThan(stageLayout(1920, 1080).stage);
  });

  it("汉字比字母宽，空名字也不会除以零", () => {
    expect(titleUnits("下雨天")).toBeGreaterThan(titleUnits("abc"));
    expect(titleUnits("")).toBe(1);
  });
});
