import { describe, expect, it } from "vitest";
import { contrast, inkPalette, readCoverInk, type Rgb } from "./coverInk";

const INK: Rgb = [25, 23, 21];
const PAPER: Rgb = [245, 241, 232];
const NIGHT_PAPER: Rgb = [43, 39, 35];

const solid = (...colors: [Rgb, number][]) =>
  colors.flatMap(([rgb, count]) => Array.from({ length: count * 4 }, () => [...rgb, 255]).flat());

describe("coverInk", () => {
  it("任何色相下，字压在色块和专色上都看得清", () => {
    for (let hue = 0; hue < 360; hue += 3) {
      const { field, spotDay, spotNight } = inkPalette({ vivid: 0.1, hue });
      expect(contrast(INK, field)).toBeGreaterThanOrEqual(4.5);
      expect(contrast([255, 255, 255], spotDay)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(INK, spotNight)).toBeGreaterThanOrEqual(4.5);
      // 专色只用于图形和大字
      expect(contrast(spotDay, PAPER)).toBeGreaterThanOrEqual(3);
      expect(contrast(spotNight, NIGHT_PAPER)).toBeGreaterThanOrEqual(3);
    }
  });

  it("鲜艳的小面积胜过大面积的灰", () => {
    const ink = readCoverInk(solid([[128, 128, 128], 80], [[20, 60, 230], 20]));
    expect(ink.hue).toBeGreaterThan(240);
    expect(ink.hue).toBeLessThan(285);
  });

  it("黑白封面、没有封面、全透明图都用陶土橙", () => {
    const terracotta = inkPalette(null).field;
    expect(terracotta).toEqual([217, 119, 87]);
    expect(
      inkPalette(readCoverInk(solid([[40, 40, 40], 50], [[240, 240, 240], 50]))).field
    ).toEqual(terracotta);
    expect(inkPalette(readCoverInk([200, 0, 0, 0, 200, 0, 0, 0])).field).toEqual(terracotta);
  });
});
