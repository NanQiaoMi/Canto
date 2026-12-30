import { describe, expect, it } from "vitest";
import { ease, stepsFor } from "./pace";

describe("动作按时间走", () => {
  it("一秒里走的步数和帧率无关", () => {
    const at = (fps: number) => stepsFor("orientalLandscape", 1000 / fps) * fps;
    expect(at(30)).toBeCloseTo(165);
    expect(at(165)).toBeCloseTo(165);
  });

  it("原来画不满的几种照当时的快慢走", () => {
    expect(stepsFor("spectrumRing", 1000 / 60)).toBeCloseTo(1);
    expect(stepsFor("cyberMatrix", 1000 / 125)).toBeCloseTo(1);
  });

  it("平滑分几次走和一次走到同一个地方", () => {
    const once = ease(0.15, 5);
    let value = 0;
    for (let i = 0; i < 5; i++) value += (1 - value) * ease(0.15, 1);
    expect(once).toBeCloseTo(value);
    expect(ease(0.15, 1)).toBe(0.15);
  });
});
