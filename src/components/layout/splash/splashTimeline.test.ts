import { describe, expect, it } from "vitest";
import { CANTO_LUNE } from "../cantoEmblemGeometry";
import {
  EMBLEM_EXTENT_X,
  SPLASH_BAR_ANGLE_DEG,
  SPLASH_COLUMN_EDGES_VW,
  SPLASH_LAYOUT,
  SPLASH_LOCK_MARKS,
  SPLASH_SPEARS,
  columnEdgeVw,
} from "./splashComposition";
import {
  HALF_BEAT_MS,
  SPLASH_CUES,
  SPLASH_REVEAL_HALF_BEATS,
  SPLASH_STEPS,
  SPLASH_TIMING,
  SPLASH_TOTAL_HALF_BEATS,
  cueVars,
  listAllCueEnds,
  staggerCue,
  toMs,
} from "./splashTimeline";

const onGrid = (value: number, grid: number) =>
  Math.abs(value / grid - Math.round(value / grid)) < 1e-9;

describe("splashTimeline", () => {
  it("runs at 112 BPM", () => {
    expect(HALF_BEAT_MS).toBeCloseTo(267.857, 2);
  });

  it("puts every cue start on the 1/8-beat grid", () => {
    Object.values(SPLASH_CUES).forEach((c) => {
      expect(onGrid(c.at, 0.25)).toBe(true);
      expect(c.len).toBeGreaterThan(0);
    });
  });

  it("finishes every cue (including staggered spears and letters) before the hold starts", () => {
    const ends = listAllCueEnds(SPLASH_SPEARS.map((s) => s.fanOrder));
    expect(Math.max(...ends)).toBeLessThanOrEqual(SPLASH_REVEAL_HALF_BEATS);
  });

  it("keeps the five acts in order", () => {
    const c = SPLASH_CUES;
    expect(c.axisH.at).toBeLessThan(c.disc.at);
    expect(c.disc.at).toBeLessThan(c.carve.at);
    expect(c.carve.at).toBeLessThan(c.stars.at);
    expect(c.stars.at).toBeLessThan(c.letters.at);
    const stepStarts = SPLASH_STEPS.map((s) => s.at);
    expect([...stepStarts].sort((a, b) => a - b)).toEqual(stepStarts);
  });

  it("lands the carve before the crescent swap and the swap before the lock", () => {
    const c = SPLASH_CUES;
    expect(c.carve.at + c.carve.len).toBeLessThanOrEqual(c.crescent.at);
    expect(c.crescent.at + c.crescent.len).toBeLessThanOrEqual(c.stars.at);
    expect(c.hole.at + c.hole.len).toBeLessThanOrEqual(c.carve.at);
  });

  it("keeps the full run around 2.95s with a ~0.4s hold", () => {
    const ends = listAllCueEnds(SPLASH_SPEARS.map((s) => s.fanOrder));
    const holdMs = toMs(SPLASH_TOTAL_HALF_BEATS - Math.max(...ends));
    expect(SPLASH_TIMING.fullMs).toBe(toMs(11));
    expect(SPLASH_TIMING.fullMs).toBeGreaterThan(2800);
    expect(SPLASH_TIMING.fullMs).toBeLessThan(3000);
    expect(holdMs).toBeGreaterThanOrEqual(400);
  });

  it("settles the underline before the first letter rises", () => {
    const { barMorph, underline, letters } = SPLASH_CUES;
    expect(barMorph.at + barMorph.len).toBeLessThanOrEqual(letters.at);
    expect(underline.at).toBeLessThan(letters.at);
    expect(underline.at + underline.len).toBeLessThanOrEqual(SPLASH_CUES.barOut.at);
  });

  it("serialises cues as CSS custom properties", () => {
    expect(cueVars({ at: 2, len: 1 })).toEqual({ "--t": "536ms", "--len": "268ms" });
    expect(staggerCue({ at: 5, len: 1.5 }, 2, 0.5)).toEqual({ at: 6, len: 1.5 });
  });
});

describe("splashComposition", () => {
  it("builds a 12-column grid inside 6vw margins", () => {
    expect(SPLASH_COLUMN_EDGES_VW).toHaveLength(13);
    expect(SPLASH_COLUMN_EDGES_VW[0]).toBe(6);
    expect(SPLASH_COLUMN_EDGES_VW[12]).toBe(94);
    expect(columnEdgeVw(SPLASH_LAYOUT.wordmarkColumn)).toBe(50);
  });

  it("keeps the wide-layout emblem and wordmark inside 6vw..94vw across desktop viewports", () => {
    const ox = columnEdgeVw(SPLASH_LAYOUT.originColumn);
    const wmX = columnEdgeVw(SPLASH_LAYOUT.wordmarkColumn);
    const rightMarginVw = 100 - SPLASH_LAYOUT.marginVw;
    const { emblem, wordmark } = SPLASH_LAYOUT;

    // 5 uppercase letters + 0.14em tracking in wide geometric sans (conservative 5.2em bound)
    const WORDMARK_EM_WIDTH = 5.2;

    const viewports = [
      { w: 768, h: 1024 },
      { w: 1024, h: 768 },
      { w: 1280, h: 720 },
      { w: 1280, h: 800 },
      { w: 1440, h: 900 },
      { w: 1920, h: 1080 },
    ];

    viewports.forEach(({ w, h }) => {
      const sPx = Math.min(
        emblem.maxPx,
        Math.max(emblem.minPx, Math.min((w * emblem.maxVw) / 100, (h * emblem.maxVh) / 100))
      );
      const sVw = (sPx / w) * 100;
      const unit = sVw / 100;
      const emblemLeft = ox - (56 - EMBLEM_EXTENT_X.min) * unit;
      const emblemRight = ox + (EMBLEM_EXTENT_X.max - 56) * unit;
      expect(emblemLeft).toBeGreaterThan(SPLASH_LAYOUT.marginVw);
      expect(emblemRight).toBeLessThan(wmX - 2);

      const wmSizePx = Math.min(sPx * wordmark.emblemRatio, (w * wordmark.maxVw) / 100);
      const wmRightVw = wmX + ((wmSizePx * WORDMARK_EM_WIDTH) / w) * 100;
      expect(wmRightVw).toBeLessThan(rightMarginVw);
    });
  });

  it("derives the lune so that it reproduces the crescent spine and cusps", () => {
    const { disc, hole } = CANTO_LUNE;
    expect(disc.cx - disc.r).toBeCloseTo(32, 1);
    const cusp = { x: 68.48, y: 38.76 };
    expect(Math.hypot(cusp.x - disc.cx, cusp.y - disc.cy)).toBeCloseTo(disc.r, 1);
    expect(Math.hypot(cusp.x - hole.cx, cusp.y - hole.cy)).toBeCloseTo(hole.r, 1);
  });

  it("fans the spears out symmetrically from the middle of the crescent", () => {
    const order = Object.fromEntries(SPLASH_SPEARS.map((s) => [s.id, s.fanOrder]));
    expect(order).toEqual({
      west: 0,
      "needle-2": 1,
      "needle-3": 1,
      nw: 2,
      sw: 2,
      "needle-1": 3,
      "needle-4": 3,
      north: 4,
      south: 4,
    });
  });

  it("aligns the diagonal bar with the crescent aperture", () => {
    expect(SPLASH_BAR_ANGLE_DEG).toBeCloseTo(-42, 0);
  });

  it("flashes one lock mark per primitive, each right when it lands", () => {
    expect(SPLASH_LOCK_MARKS.map((m) => m.id)).toEqual(["disc", "hole", "node-up", "node-down"]);
    SPLASH_LOCK_MARKS.forEach((m) => {
      expect(m.cueAt).toBeLessThanOrEqual(SPLASH_CUES.carve.at + SPLASH_CUES.carve.len);
    });
  });
});

describe("splash bar & orbit reveal", () => {
  it("morphs the 50-unit diagonal bar into a 42-unit underline", async () => {
    const { SPLASH_BAR_POSE } = await import("./splashComposition");
    expect(SPLASH_BAR_POSE.finalScale).toBeCloseTo(0.84, 2);
    // 斜杠中心应落在 O 东侧 36 单位：左端 + 半长沿 -42° 轴
    const rad = (42 * Math.PI) / 180;
    const cx = SPLASH_BAR_POSE.diagonalLeftEnd.dx + 25 * Math.cos(rad);
    const cy = SPLASH_BAR_POSE.diagonalLeftEnd.dy - 25 * Math.sin(rad);
    expect(cx).toBeCloseTo(36, 1);
    expect(cy).toBeCloseTo(0, 1);
  });

  it("starts each orbit reveal stroke at the orbit's own start angle", async () => {
    const { SPLASH_ORBIT_REVEAL } = await import("./splashComposition");
    expect(SPLASH_ORBIT_REVEAL.outer.d).toMatch(
      /^M 73(\.\d+)? 78\.\d+ A 33 33 0 1 1 73(\.\d+)? 21\.\d+$/
    );
    expect(SPLASH_ORBIT_REVEAL.inner.d).toMatch(/ A 27\.2 27\.2 0 1 1 /);
  });
});
