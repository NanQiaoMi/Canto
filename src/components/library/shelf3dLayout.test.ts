import { describe, expect, it } from "vitest";
import { computeShelfLayout, SHELF_FOV, SHELF_FRONT_Z } from "./shelf3dLayout";

const card = { width: 2.4, height: 3 };

describe("computeShelfLayout", () => {
  it.each([
    [320, 568],
    [390, 844],
    [768, 1024],
    [844, 390],
    [1280, 720],
    [1920, 1080],
  ])("keeps the front card between header and footer at %ix%i", (width, height) => {
    for (const detailOpen of [false, true]) {
      const l = computeShelfLayout(width, height, detailOpen, card);
      const px =
        height / (2 * Math.tan((SHELF_FOV * Math.PI) / 360) * (l.distance - SHELF_FRONT_Z));
      const centreY = height / 2 - l.offsetY;
      const centreX = width / 2 - l.offsetX;
      expect(centreY - (card.height * px) / 2).toBeGreaterThanOrEqual(l.headerHeight);
      expect(centreY + (card.height * px) / 2).toBeLessThanOrEqual(height - l.footerHeight);
      expect(centreX - (card.width * px) / 2).toBeGreaterThan(0);
      const right = l.sidePanel && detailOpen ? width - l.panelWidth : width;
      expect(centreX + (card.width * px) / 2).toBeLessThan(right);
    }
  });
});
