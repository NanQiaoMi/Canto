import { describe, expect, it } from "vitest";
import { cropForSpines, engraveSpines } from "./spineArt";

const cover = (side: number, paint: (x: number, y: number) => number) => {
  const pixels = new Uint8ClampedArray(side * side * 4);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const v = paint(x, y);
      pixels.set([v, v, v, 255], (y * side + x) * 4);
    }
  }
  return pixels;
};
const mean = (ink: Uint8ClampedArray, width: number, keep: (x: number) => boolean) => {
  const kept = [...ink].filter((_, i) => keep(i % width));
  return kept.reduce((sum, value) => sum + value, 0) / kept.length / 255;
};

describe("书脊上的画", () => {
  it("深线刻暗处，浅线刻亮处，两份合起来是同一幅画", () => {
    const picture = cropForSpines(
      cover(64, (x) => (x < 32 ? 20 : 235)),
      64,
      2
    );
    expect([picture.width, picture.height]).toEqual([64, 32]);
    const { dark, light } = engraveSpines(200, 100, 5, picture);
    const left = (x: number) => x < 90;
    const right = (x: number) => x > 110;
    expect(mean(dark, 200, left)).toBeGreaterThan(0.7);
    expect(mean(dark, 200, right)).toBeLessThan(0.25);
    expect(mean(light, 200, left)).toBeLessThan(0.25);
    expect(mean(light, 200, right)).toBeGreaterThan(0.7);
  });

  it("裁横幅时挑有内容的一段，不裁到一片空", () => {
    // 只有下面三分之一有黑白格
    const pixels = cover(90, (x, y) => (y < 60 ? 240 : (x >> 3) % 2 ? 10 : 240));
    const { values } = cropForSpines(pixels, 90, 3);
    expect(values.filter((value) => value > 0.8).length).toBeGreaterThan(values.length / 5);
  });

  it("只有两三条书脊时裁竖条；单色封面也不出错", () => {
    const picture = cropForSpines(
      cover(40, () => 120),
      40,
      0.4
    );
    expect([picture.width, picture.height]).toEqual([16, 40]);
    const { dark } = engraveSpines(40, 100, 5, picture);
    expect(dark.some(Number.isNaN)).toBe(false);
  });
});
