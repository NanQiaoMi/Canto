import { describe, expect, it } from "vitest";
import { DEFAULT_EQ_PRESETS } from "@/store/eqStore";
import {
  EQ_FREQUENCIES,
  chainDb,
  fromStoredBands,
  peakBoostDb,
  peakingDb,
  solveFilterGains,
  toStoredBands,
} from "./eqResponse";

const RATES = [44100, 48000, 96000];
const miss = (targets: number[], rate: number) => {
  const gains = solveFilterGains(targets, rate);
  return Math.max(
    ...EQ_FREQUENCIES.map((hz, i) => Math.abs(chainDb(hz, gains, rate) - targets[i]))
  );
};

describe("均衡器频率响应", () => {
  it("存进去和读出来一样", () => {
    const gains = [1, -2, 3, -4, 5, -6, 7, -8, 9, -10];
    expect(toStoredBands(gains)).toHaveLength(30);
    expect(fromStoredBands(toStoredBands(gains))).toEqual(gains);
  });

  it("单独一段在自己的频率上正好是标的数", () => {
    expect(peakingDb(1000, 1000, 6, 48000)).toBeCloseTo(6);
    expect(peakingDb(1000, 1000, -9, 48000)).toBeCloseTo(-9);
  });

  it("每个预设、单拉一段、全部拉满，都落在滑杆标的数上（误差 1 分贝以内）", () => {
    for (const rate of RATES) {
      for (const bands of Object.values(DEFAULT_EQ_PRESETS)) {
        expect(miss(fromStoredBands(bands), rate)).toBeLessThan(1);
      }
      for (const gain of [-12, 12]) {
        expect(miss(new Array(10).fill(gain), rate)).toBeLessThan(1);
        EQ_FREQUENCIES.forEach((_, band) => {
          const only = new Array(10).fill(0);
          only[band] = gain;
          expect(miss(only, rate)).toBeLessThan(1);
        });
      }
    }
  });

  it("一高一低交错拉满也不超过 1 分贝", () => {
    const zigzag = EQ_FREQUENCIES.map((_, i) => (i % 2 ? 12 : -12));
    for (const rate of RATES) expect(miss(zigzag, rate)).toBeLessThan(1);
  });

  it("没有提升就不降音量；提了多少，至少降多少", () => {
    expect(peakBoostDb(new Array(10).fill(0), 48000)).toBe(0);
    expect(
      peakBoostDb(solveFilterGains([-6, 0, 0, 0, 0, 0, 0, 0, 0, 0], 48000), 48000)
    ).toBeLessThan(1);
    const gains = solveFilterGains(fromStoredBands(DEFAULT_EQ_PRESETS.bass), 48000);
    expect(peakBoostDb(gains, 48000)).toBeGreaterThanOrEqual(6.9);
  });
});
