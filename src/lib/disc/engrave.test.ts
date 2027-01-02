import { describe, expect, it } from "vitest";
import { coverDarkness, engrave, gapFor, loudnessOf } from "./engrave";

const cover = (side: number, paint: (x: number, y: number) => [number, number, number]) => {
  const pixels = new Uint8ClampedArray(side * side * 4);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) pixels.set([...paint(x, y), 255], (y * side + x) * 4);
  }
  return pixels;
};

/** 圆里某一片的平均墨量，0–1 */
const inkIn = (ink: Uint8ClampedArray, size: number, keep: (x: number, y: number) => boolean) => {
  let sum = 0;
  let count = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (Math.hypot(x - size / 2, y - size / 2) > size / 2 - 4 || !keep(x, y)) continue;
      sum += ink[y * size + x] / 255;
      count += 1;
    }
  }
  return sum / count;
};

describe("engrave", () => {
  const size = 240;
  const gap = 5;

  it("cuts thick lines where the cover is dark and thin ones where it is light", () => {
    const darkness = coverDarkness(cover(64, (x) => (x < 32 ? [20, 20, 20] : [235, 235, 235])));
    const ink = engrave({ size, gap, darkness });
    expect(inkIn(ink, size, (x) => x < size / 2 - 6)).toBeGreaterThan(0.75);
    expect(inkIn(ink, size, (x) => x > size / 2 + 6)).toBeLessThan(0.2);
  });

  it("still shows a picture on a nearly black cover", () => {
    const darkness = coverDarkness(cover(64, (x) => (x < 32 ? [4, 4, 4] : [44, 40, 40])));
    const ink = engrave({ size, gap, darkness });
    const left = inkIn(ink, size, (x) => x < size / 2 - 6);
    const right = inkIn(ink, size, (x) => x > size / 2 + 6);
    expect(left - right).toBeGreaterThan(0.4);
  });

  it("does not blow up the noise of a single-colour cover", () => {
    const darkness = coverDarkness(
      cover(64, (x, y) => ((x + y) % 2 ? [90, 90, 90] : [94, 94, 94]))
    );
    expect(Math.max(...darkness) - Math.min(...darkness)).toBeLessThan(0.35);
  });

  it("leaves the corners outside the record empty", () => {
    const ink = engrave({ size, gap });
    expect(ink[0]).toBe(0);
    expect(ink[size * size - 1]).toBe(0);
  });

  it("only trembles where the song is loud: the song runs from the rim to the centre", () => {
    const loudness = new Uint8Array(1000).fill(255, 0, 500);
    const plain = engrave({ size, gap });
    const loud = engrave({ size, gap, loudness });
    // 前一半时间占外圈一半面积，分界在 R/√2
    const border = (size / 2 - 1) / Math.SQRT2;
    const changed = (inside: boolean) => {
      let count = 0;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const r = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2);
          if (inside ? r > border - gap : r < border + gap) continue;
          if (plain[y * size + x] !== loud[y * size + x]) count += 1;
        }
      }
      return count;
    };
    expect(changed(false)).toBeGreaterThan(1000);
    expect(changed(true)).toBe(0);
  });
});

describe("loudnessOf", () => {
  it("keeps the peaks, scaled to the loudest moment", () => {
    const samples = new Float32Array(1000);
    samples[100] = -0.5;
    samples[900] = 0.25;
    const loudness = loudnessOf(samples, 10);
    expect([...loudness]).toEqual([0, 255, 0, 0, 0, 0, 0, 0, 0, 128]);
  });

  it("copes with silence and with clips shorter than the number of points", () => {
    expect(Math.max(...loudnessOf(new Float32Array(100), 10))).toBe(0);
    expect([...loudnessOf(new Float32Array([1, 0.5]), 4)]).toEqual([255, 255, 128, 128]);
  });
});

it("small records get fewer grooves instead of a blur", () => {
  expect(gapFor(90)).toBeGreaterThanOrEqual(2.2);
  expect(gapFor(2000)).toBeLessThanOrEqual(5.2);
});
