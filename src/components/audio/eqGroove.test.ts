import { describe, expect, it } from "vitest";
import { buildGroove, gainAt } from "./eqGroove";

const ys = (path: string) => Array.from(path.matchAll(/ ([\d.-]+)/g), (match) => Number(match[1]));

describe("eqGroove", () => {
  it("passes through every band and stays level at the ends", () => {
    const gains = [8, 7, 5, 2, 0, -1, 0, 1, 3, 4];
    gains.forEach((gain, band) => expect(gainAt(gains, band)).toBeCloseTo(gain));
    expect(gainAt(gains, -3)).toBeCloseTo(8);
    expect(gainAt(gains, 20)).toBeCloseTo(4);
  });

  it("draws straight lines when flat and bends the near ones more", () => {
    const flat = buildGroove(Array(10).fill(0), 700, 500);
    expect(new Set(ys(flat.curve))).toEqual(new Set([250]));

    const { lines, y } = buildGroove([0, 0, 0, 0, 12, 0, 0, 0, 0, 0], 700, 500);
    const bend = (path: string) => Math.max(...ys(path)) - Math.min(...ys(path));
    expect(bend(lines[15].d)).toBeGreaterThan(bend(lines[25].d));
    expect(bend(lines[29].d)).toBeLessThan(12);
    expect(y(12)).toBeLessThan(y(0));
  });
});
