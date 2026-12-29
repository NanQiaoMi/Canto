import { describe, expect, it } from "vitest";
import {
  HANDOFF_CUES,
  LETTER_STEP_MS,
  ORBIT_STEP_MS,
  SPEAR_STEP_MS,
  SPLASH_CUES,
  SPLASH_TIMING,
  WORDMARK,
  glide,
  progress,
  settle,
  stepFor,
} from "./splashTimeline";

describe("splashTimeline", () => {
  it("finishes every move, stragglers included, before the picture holds still", () => {
    const { spears, letters, orbits, ...rest } = SPLASH_CUES;
    const ends = [
      ...Object.values(rest).map((cue) => cue.end),
      spears.end + 4 * SPEAR_STEP_MS,
      letters.end + (WORDMARK.length - 1) * LETTER_STEP_MS,
      orbits.end + ORBIT_STEP_MS,
    ];
    expect(Math.max(...ends)).toBeLessThanOrEqual(SPLASH_TIMING.stillMs);
    expect(SPLASH_TIMING.stillMs).toBeLessThan(SPLASH_TIMING.handoffMs);
  });

  it("starts nothing of the handoff early and ends it on time", () => {
    for (const cue of Object.values(HANDOFF_CUES)) {
      expect(cue.at).toBeGreaterThanOrEqual(SPLASH_TIMING.handoffMs);
      expect(cue.end).toBeLessThanOrEqual(SPLASH_TIMING.endMs);
    }
    expect(SPLASH_TIMING.endMs).toBeLessThanOrEqual(3500);
  });

  it("eases from exactly 0 to exactly 1", () => {
    for (const ease of [settle, glide]) {
      expect(ease(0)).toBe(0);
      expect(ease(1)).toBe(1);
    }
    expect(progress(0, SPLASH_CUES.cut)).toBe(0);
    expect(progress(9999, SPLASH_CUES.cut)).toBe(1);
  });

  it("swallows a single stall but keeps real time on a slow machine", () => {
    expect(stepFor(16, 16)).toBe(16);
    expect(stepFor(600, 16)).toBe(SPLASH_TIMING.stallMs);
    expect(stepFor(200, 200)).toBe(200);
    expect(stepFor(5000, 200)).toBe(SPLASH_TIMING.slowStepMs);
  });
});
