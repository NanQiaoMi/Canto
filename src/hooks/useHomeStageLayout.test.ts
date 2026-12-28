import { describe, expect, it } from "vitest";
import { STAGE_ROW_RATIO, computeHomeStageLayout } from "./useHomeStageLayout";

describe("computeHomeStageLayout", () => {
  it.each([
    [320, 568],
    [390, 844],
    [768, 1024],
    [1280, 720],
    [1400, 900],
    [1920, 1080],
    [2560, 1440],
  ])("keeps clock, cover, caption and shelf entry apart at %ix%i", (width, height) => {
    const layout = computeHomeStageLayout(width, height);
    const clockBottom = layout.clockTop + layout.clockFontSize * 1.5 + 24;
    expect(layout.showClock).toBe(true);
    expect(layout.stageTop).toBeGreaterThan(clockBottom);
    // 封面行 + 歌名区放得进时钟与歌单架之间
    const content = layout.sleeveSize * STAGE_ROW_RATIO + 90;
    expect(content).toBeLessThanOrEqual(height - layout.stageTop - layout.stageBottom);
    // 居中卡片放大 1.08 后仍在屏幕内
    expect(layout.sleeveSize * 1.08).toBeLessThan(width * 0.75);
  });

  it("enlarges the cover on big windows only", () => {
    expect(computeHomeStageLayout(1400, 900).sleeveSize).toBe(324);
    expect(computeHomeStageLayout(1920, 1080).sleeveSize).toBe(388);
    expect(computeHomeStageLayout(3840, 2160).sleeveSize).toBe(460);
  });

  it("drops the clock when the window is too short for it", () => {
    const layout = computeHomeStageLayout(844, 390);
    expect(layout.showClock).toBe(false);
    expect(layout.sleeveSize).toBeGreaterThanOrEqual(96);
  });
});
