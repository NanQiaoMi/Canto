import { describe, expect, it } from "vitest";
import {
  computeFullscreenLyricSize,
  customLyricColor,
  lyricSpacing,
  printedLyricColor,
} from "./lyricLayout";

describe("computeFullscreenLyricSize", () => {
  it("scales the current line with the window and the user's size", () => {
    expect(computeFullscreenLyricSize(390, 844, 16)).toBe(34);
    expect(computeFullscreenLyricSize(1920, 1080, 16)).toBe(96);
    expect(computeFullscreenLyricSize(1920, 1080, 24)).toBe(144);
  });
});

describe("customLyricColor", () => {
  it("treats the old white defaults as unset and keeps real choices", () => {
    for (const white of ["#fff", "#FFFFFF", "rgba(255,255,255,0.7)", "rgb(255, 255, 255)", ""]) {
      expect(customLyricColor(white)).toBeUndefined();
    }
    expect(customLyricColor("#ffd700")).toBe("#ffd700");
    expect(customLyricColor("rgba(255,215,0,0.5)")).toBe("rgba(255,215,0,0.5)");
  });

  it("mixes ink into a chosen color so it stays readable on paper", () => {
    expect(printedLyricColor("#ffffff")).toBeUndefined();
    expect(printedLyricColor("#ffd700")).toMatch(/^color-mix\(.*#ffd700.*--c-ink/);
  });
});

describe("lyricSpacing", () => {
  it("keeps today's look at the default and grows with the setting", () => {
    expect(lyricSpacing(1.5, 40)).toEqual({ lineHeight: 1.3, gap: 40 });
    expect(lyricSpacing(2, 40).gap).toBeGreaterThan(40);
  });
});
