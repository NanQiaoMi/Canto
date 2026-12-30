import { describe, expect, it } from "vitest";
import { grooveOf, groovePath, layoutRows, secondsPerRow } from "./groove";

describe("grooveOf", () => {
  it("按平均响度算，时长来自真正的声音", () => {
    const samples = new Float32Array(1000).fill(0.5, 500);
    const groove = grooveOf(samples, 100, 10);
    expect([...groove.levels]).toEqual([0, 0, 0, 0, 0, 255, 255, 255, 255, 255]);
    expect(groove.duration).toBe(10);
  });

  it("一声爆音不会把整首压平，全程无声也不出错", () => {
    const samples = new Float32Array(1000).fill(0.1);
    samples[0] = 1;
    expect(grooveOf(samples, 100, 1000).levels[500]).toBe(255);
    expect(Math.max(...grooveOf(new Float32Array(100), 100, 10).levels)).toBe(0);
  });
});

describe("分行", () => {
  it("优先用 5 秒的倍数，最后一行不留线头", () => {
    expect(secondsPerRow(271, 10)).toBe(35);
    expect(secondsPerRow(130, 10)).toBe(15);
    for (const duration of [7, 61, 90.4, 180, 301, 3605]) {
      for (const max of [2, 3, 7, 12]) {
        const seconds = secondsPerRow(duration, max);
        expect(Number.isInteger(seconds)).toBe(true);
        expect(Math.ceil(duration / seconds)).toBeLessThanOrEqual(max);
      }
    }
  });

  it("从头到尾不重不漏，全部放得进一屏，正在放的那行放大", () => {
    const rows = layoutRows(271, 152, { height: 600, minRow: 58, maxRow: 78 });
    expect(rows[0].from).toBe(0);
    expect(rows.at(-1)!.to).toBe(271);
    rows.slice(1).forEach((row, i) => {
      expect(row.from).toBe(rows[i].to);
      expect(row.top).toBeCloseTo(rows[i].top + rows[i].height);
    });
    expect(rows[0].top).toBeGreaterThanOrEqual(0);
    expect(rows.at(-1)!.top + rows.at(-1)!.height).toBeLessThanOrEqual(600.001);
    const now = rows.filter((row) => row.isNow);
    expect(now).toHaveLength(1);
    expect(now[0].from).toBeLessThanOrEqual(152);
    expect(now[0].to).toBeGreaterThan(152);
    expect(now[0].height).toBeGreaterThan(rows[0].height);
  });

  it("放到最后一刻停在最后一行，没有时长就不画", () => {
    const space = { height: 300, minRow: 44, maxRow: 58 };
    expect(layoutRows(100, 100, space).at(-1)!.isNow).toBe(true);
    expect(layoutRows(0, 0, space)).toEqual([]);
  });
});

it("响的地方线抖得大，安静的地方是直线", () => {
  const groove = { levels: new Uint8Array(100).fill(255, 50), duration: 100 };
  const heights = (from: number, to: number) =>
    groovePath(groove, { from, to }, 60, 10, 5)
      .slice(1)
      .split("L")
      .map((point) => Math.abs(Number(point.split(" ")[1])));
  expect(Math.max(...heights(0, 40))).toBe(0);
  expect(Math.max(...heights(60, 100))).toBeGreaterThan(9);
  expect(Math.max(...heights(60, 100))).toBeLessThanOrEqual(10);
});
