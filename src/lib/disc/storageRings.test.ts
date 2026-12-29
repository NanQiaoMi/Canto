import { describe, expect, it } from "vitest";
import { shareText, STORAGE_LABEL_RADIUS, storageRings } from "./storageRings";

describe("占用空间的唱片", () => {
  it("圈宽按大小分，一圈挨着一圈铺到边；太少的不画", () => {
    const rings = storageRings([
      { id: "music", bytes: 750 },
      { id: "offline", bytes: 245 },
      { id: "art", bytes: 5 },
    ]);
    expect(rings.map(({ id }) => id)).toEqual(["music", "offline"]);
    const [first, last] = rings;
    expect(first.radius - first.width / 2).toBeCloseTo(STORAGE_LABEL_RADIUS);
    expect(last.radius - last.width / 2).toBeCloseTo(first.radius + first.width / 2);
    expect(last.radius + last.width / 2).toBeCloseTo(49);
    expect(first.width / last.width).toBeCloseTo(750 / 245);
  });

  it("占得很少也照实写", () => {
    expect(storageRings([{ id: "a", bytes: 0 }])).toEqual([]);
    expect(shareText(5, 1000)).toBe("不到 1%");
    expect(shareText(0, 1000)).toBe("没有");
    expect(shareText(250, 1000)).toBe("25%");
  });
});
