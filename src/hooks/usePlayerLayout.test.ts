import { describe, expect, it } from "vitest";
import { computePlayerLayout } from "./usePlayerLayout";

describe("computePlayerLayout", () => {
  it.each([
    [320, 568],
    [390, 844],
    [768, 1024],
    [1280, 720],
    [1400, 900],
    [1920, 1080],
  ])("fits cover, info, actions and dock inside %ix%i", (width, height) => {
    const l = computePlayerLayout(width, height);
    expect(l.coverSize).toBeGreaterThanOrEqual(96);
    expect(l.coverSize).toBeLessThan(width * 0.75);
    const info = l.compactInfo ? 62 : 124;
    const used = l.paddingTop + l.coverSize + info + 44 + l.dockHeight + l.paddingBottom;
    expect(used).toBeLessThan(height);
  });

  it("stacks into one column on narrow windows and hides the cover when there is no room", () => {
    expect(computePlayerLayout(390, 844).twoColumns).toBe(false);
    expect(computePlayerLayout(1280, 720).twoColumns).toBe(true);
    const landscapePhone = computePlayerLayout(844, 390);
    expect(landscapePhone.twoColumns).toBe(true);
    expect(landscapePhone.coverSize).toBe(0);
  });
});
