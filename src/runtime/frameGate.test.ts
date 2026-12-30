import { describe, expect, it } from "vitest";
import { createFrameGate, createVisualRuntime } from "./visualRuntime";

const countDrawn = (hz: number, cap: number | null, seconds = 4) => {
  const isDue = createFrameGate(() => cap);
  let drawn = 0;
  for (let i = 0; i < hz * seconds; i++) if (isDue(1000 + (i * 1000) / hz)) drawn++;
  return drawn / seconds;
};

describe("限帧", () => {
  it("不同刷新率的屏上都是每秒 30 帧", () => {
    for (const hz of [60, 75, 120, 144, 165]) {
      expect(Math.abs(countDrawn(hz, 30) - 30)).toBeLessThanOrEqual(0.5);
    }
  });

  it("不限时每次都画", () => {
    expect(countDrawn(165, null)).toBe(165);
  });

  it("切走很久再回来不会补画一串", () => {
    const isDue = createFrameGate(() => 30);
    expect(isDue(0)).toBe(true);
    expect(isDue(60_000)).toBe(true);
    expect(isDue(60_010)).toBe(false);
  });
});

describe("用户选的档位", () => {
  const run = (pick: "medium" | null) => {
    let tick: ((time: number) => void) | null = null;
    const runtime = createVisualRuntime({
      scheduler: {
        request: (callback: (time: number) => void) => ((tick = callback), 1),
        cancel: () => undefined,
      } as never,
      isHidden: () => false,
      onVisibilityChange: () => () => undefined,
      createLongTaskObserver: () => null,
    });
    if (pick) runtime.pickQuality(pick);
    runtime.setQuality("low");
    runtime.subscribe("test", () => undefined);
    for (let i = 0; i < 60 * 12; i++) tick!((i * 1000) / 60);
    return runtime.qualityTier;
  };

  it("流畅了也只升到选的那一档", () => {
    expect(run("medium")).toBe("medium");
    expect(run(null)).toBe("high");
  });
});
