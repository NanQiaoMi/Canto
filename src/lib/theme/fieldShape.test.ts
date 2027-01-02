import { describe, expect, it } from "vitest";
import { bandCorners, readFieldShape, toPolygon } from "./fieldShape";

describe("fieldShape", () => {
  it("斜带的四个角按左上、右上、右下、左下排，下沿成为色块的右边", () => {
    const corners = bandCorners([500, 400], 2000, 200, (-42 * Math.PI) / 180);
    const [topLeft, topRight, bottomRight, bottomLeft] = corners;
    expect(topLeft[1]).toBeLessThan(400);
    expect(bottomLeft[1]).toBeGreaterThan(400);
    expect(topRight[0]).toBeGreaterThan(topLeft[0]);
    expect(bottomRight[0]).toBeGreaterThan(bottomLeft[0]);
    expect(Math.hypot(topRight[0] - topLeft[0], topRight[1] - topLeft[1])).toBeCloseTo(200);
    expect(Math.hypot(topRight[0] - bottomRight[0], topRight[1] - bottomRight[1])).toBeCloseTo(
      2000
    );
  });

  it("已经裁好的色块原样取用；铺满整屏时斜边留在屏幕外", () => {
    const el = document.createElement("div");
    document.body.append(el);
    el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 500 }) as DOMRect;
    expect(readFieldShape(el).clip).toBe(
      toPolygon([
        [0, 0],
        [1110, 0],
        [1000, 500],
        [0, 500],
      ])
    );
    el.style.clipPath = "polygon(0px 0px, 50px 0px, 40px 100%, 0px 100%)";
    expect(readFieldShape(el).clip).toContain("50px 0px");
    el.remove();
  });
});
