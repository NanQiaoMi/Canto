import { describe, expect, it } from "vitest";
import {
  clampPillPosition,
  EDGE_GAP,
  getDefaultPillPosition,
  getPillWidth,
  PILL_HEIGHT,
} from "./floatingPosition";

const VIEWPORTS = [
  { width: 1400, height: 900 },
  { width: 1024, height: 768 },
  { width: 390, height: 844 },
];

describe("floatingPosition", () => {
  it.each(VIEWPORTS)("keeps the default pill fully inside $width px", (viewport) => {
    const { x, y } = getDefaultPillPosition(viewport);
    expect(x).toBeGreaterThanOrEqual(EDGE_GAP);
    expect(x + getPillWidth(viewport)).toBeLessThanOrEqual(viewport.width - EDGE_GAP);
    expect(y + PILL_HEIGHT).toBeLessThanOrEqual(viewport.height - EDGE_GAP);
    expect(y).toBeGreaterThan(viewport.height / 2);
  });

  it("pulls a dragged pill back in when the window shrinks", () => {
    const dragged = { x: 980, y: 820 };
    expect(clampPillPosition(dragged, VIEWPORTS[0])).toEqual({ x: 980, y: 820 });
    expect(clampPillPosition(dragged, VIEWPORTS[1])).toEqual({ x: 608, y: 700 });
  });
});
