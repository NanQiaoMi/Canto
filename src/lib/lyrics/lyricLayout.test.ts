import { describe, expect, it } from "vitest";
import { computeFullscreenLyricLayout, lyricSpacing } from "./lyricLayout";

describe("computeFullscreenLyricLayout", () => {
  it("scales the current line with the window and the user's size", () => {
    expect(computeFullscreenLyricLayout(390, 844, 16).fontSize).toBe(30);
    expect(computeFullscreenLyricLayout(1920, 1080, 16).fontSize).toBe(56);
    expect(computeFullscreenLyricLayout(1920, 1080, 24).fontSize).toBe(84);
  });

  it("always leaves room for lyrics between the buttons and the dock", () => {
    for (const [width, height] of [
      [320, 568],
      [844, 390],
      [1280, 720],
    ]) {
      const { top, bottom, fontSize } = computeFullscreenLyricLayout(width, height, 16);
      expect(height - top - bottom).toBeGreaterThan(fontSize * 4);
    }
  });
});

describe("lyricSpacing", () => {
  it("keeps today's look at the default and grows with the setting", () => {
    expect(lyricSpacing(1.5, 40)).toEqual({ lineHeight: 1.3, gap: 40 });
    expect(lyricSpacing(2, 40).gap).toBeGreaterThan(40);
  });
});
