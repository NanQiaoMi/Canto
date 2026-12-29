import { describe, expect, it } from "vitest";
import { discName, patternDarkness } from "./pattern";

const draw = (title: string, artist?: string) => patternDarkness(discName({ title, artist }), 60);
/** 两幅图案平均差多少，0–1 */
const gap = (a: Float32Array, b: Float32Array) =>
  a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length;

describe("patternDarkness", () => {
  it("gives the same song the same picture every time", () => {
    expect(draw("晴天", "周杰伦")).toEqual(draw(" 晴天 ", "周杰伦"));
    expect(draw("Yellow", "Coldplay")).toEqual(draw("yellow", "COLDPLAY"));
  });

  it("gives songs whose names differ by one letter clearly different pictures", () => {
    const pictures = Array.from({ length: 24 }, (_, i) => draw(`Track ${i + 1}`));
    for (let i = 0; i < pictures.length; i++) {
      for (let j = 0; j < i; j++) expect(gap(pictures[i], pictures[j])).toBeGreaterThan(0.05);
    }
  });

  it("tells apart two songs with the same title by different artists", () => {
    expect(gap(draw("红豆", "甲"), draw("红豆", "乙"))).toBeGreaterThan(0.05);
  });

  it("always has light and dark areas, never a blank or a black record", () => {
    for (let i = 0; i < 60; i++) {
      const picture = draw(`歌 ${i}`);
      const dark = picture.filter((value) => value > 0.5).length / picture.length;
      expect(dark).toBeGreaterThan(0.08);
      expect(dark).toBeLessThan(0.92);
    }
  });

  it("has nothing to draw for a song without a name", () => {
    expect(discName({})).toBe("");
  });
});
