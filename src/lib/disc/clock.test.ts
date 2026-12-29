import { describe, expect, it } from "vitest";
import {
  DRIFT_PX,
  blankGroove,
  clockAngles,
  driftAt,
  spokenTime,
  turnForward,
  twoDigits,
  untilNextSecond,
} from "./clock";

const at = (hour: number, minute = 0, second = 0) => new Date(2026, 11, 29, hour, minute, second);

describe("唱片钟", () => {
  it("时针和分针跟着更小的单位一起走", () => {
    expect(clockAngles(at(0))).toEqual({ hour: 0, minute: 0, second: 0 });
    expect(clockAngles(at(15, 30))).toEqual({ hour: 105, minute: 180, second: 0 });
    const { hour, minute, second } = clockAngles(at(23, 59, 59));
    expect(second).toBe(354);
    expect(minute).toBeCloseTo(359.9);
    expect(hour).toBeCloseTo(359.99, 1);
  });

  it("过整分接着往前转，不倒回去", () => {
    expect(turnForward(354, 0)).toBe(360);
    expect(turnForward(360, 6)).toBe(366);
    expect(turnForward(714, 0)).toBe(720);
    expect(turnForward(12, 12)).toBe(12);
  });

  it("对齐到下一个整秒", () => {
    expect(untilNextSecond(5_000)).toBe(1000);
    expect(untilNextSecond(5_999)).toBe(1);
  });

  it.each([
    [at(0, 5), "凌晨 0 点 5 分"],
    [at(6), "上午 6 点整"],
    [at(12, 1), "中午 12 点 1 分"],
    [at(15, 42), "下午 3 点 42 分"],
    [at(23, 59), "晚上 11 点 59 分"],
  ])("把时间念成话 %#", (date, text) => {
    expect(spokenTime(date)).toBe(text);
  });

  it("大字补成两位", () => {
    expect([twoDigits(0), twoDigits(7), twoDigits(23)]).toEqual(["00", "07", "23"]);
  });

  it("三分钟挪一次，绕一圈平均下来还在原位，不超出留白", () => {
    const minute = 60_000;
    expect(driftAt(0)).toEqual(driftAt(3 * minute - 1));
    expect(driftAt(3 * minute)).not.toEqual(driftAt(0));
    const steps = Array.from({ length: 9 }, (_, i) => driftAt(i * 3 * minute));
    expect(new Set(steps.map(String)).size).toBe(9);
    for (const axis of [0, 1]) {
      expect(steps.reduce((sum, step) => sum + step[axis], 0)).toBe(0);
      expect(Math.max(...steps.map((step) => Math.abs(step[axis])))).toBeLessThanOrEqual(DRIFT_PX);
    }
  });

  it("空唱片的线从外圈绕到片心", () => {
    const path = blankGroove(10, 50, 10);
    expect(path.startsWith("M50 0.00A")).toBe(true);
    expect(path.match(/A/g)).toHaveLength(20);
    expect(path.endsWith("50 40.00")).toBe(true);
  });
});
