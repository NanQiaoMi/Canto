import { describe, expect, it } from "vitest";
import { angleAt, layoutRings, ringPath, timeAtPoint, type RingSpace } from "./rings";

const wide: RingSpace = { width: 1300, height: 680, cx: 1260, cy: 360, inner: 585 };
const phone: RingSpace = { width: 370, height: 620, cx: 400, cy: 310, inner: 86 };

describe("layoutRings", () => {
  it.each([wide, phone])("从外往里首尾相接，正在放的那圈放宽，不压到唱片也不出屏", (space) => {
    const rings = layoutRings(270, 100, space);
    expect(rings.length).toBeGreaterThan(3);
    expect(rings[0].from).toBe(0);
    expect(rings.at(-1)!.to).toBe(270);
    rings.slice(1).forEach((ring, i) => {
      expect(ring.from).toBe(rings[i].to);
      expect(ring.radius + ring.band / 2).toBeCloseTo(rings[i].radius - rings[i].band / 2);
    });
    const last = rings.at(-1)!;
    expect(last.radius - last.band / 2).toBeCloseTo(space.inner);
    const now = rings.filter((ring) => ring.isNow);
    expect(now).toHaveLength(1);
    expect(now[0].from <= 100 && 100 < now[0].to).toBe(true);
    for (const { radius, start, end } of rings)
      for (const angle of [start, 0, end]) {
        const [x, y] = [space.cx - Math.cos(angle) * radius, space.cy + Math.sin(angle) * radius];
        expect(x).toBeLessThan(space.width);
        expect(y).toBeGreaterThan(-0.01);
        expect(y).toBeLessThan(space.height + 0.01);
      }
  });

  it("换了一圈，每圈从哪放到哪、线抖几下都不变", () => {
    const keep = (time: number) =>
      layoutRings(270, time, wide).map(({ from, to, steps, waves }) => ({
        from,
        to,
        steps,
        waves,
      }));
    expect(keep(10)).toEqual(keep(200));
  });

  it("短歌不凑圈数，放完停在最后一圈，没有地方就不画", () => {
    expect(layoutRings(30, 0, wide)).toHaveLength(3);
    expect(layoutRings(270, 270, wide).at(-1)!.isNow).toBe(true);
    expect(layoutRings(0, 0, wide)).toEqual([]);
    expect(layoutRings(270, 0, { ...wide, height: 0 })).toEqual([]);
  });
});

it("点线上哪里就是哪一秒，线以外的地方不算", () => {
  const rings = layoutRings(270, 100, wide);
  const at = (time: number, out = 0) => {
    const ring = rings.find((item) => time < item.to)!;
    const angle = angleAt(ring, time);
    const radius = ring.radius + out;
    return timeAtPoint(
      rings,
      wide,
      wide.cx - Math.cos(angle) * radius,
      wide.cy + Math.sin(angle) * radius
    );
  };
  for (const time of [1, 60, 100, 250]) expect(at(time)).toBeCloseTo(time);
  expect(at(60, 10)).toBeCloseTo(60);
  expect(timeAtPoint(rings, wide, 0, 20)).toBeNull();
  expect(timeAtPoint(rings, wide, wide.cx, wide.cy)).toBeNull();
});

it("安静的一圈是光滑的弧，响的一圈会抖，但不出自己那一条", () => {
  const ring = layoutRings(100, 0, wide)[0];
  const spread = (level: number) => {
    const path = ringPath({ levels: new Uint8Array(200).fill(level), duration: 100 }, ring, wide);
    const radii = path
      .slice(1)
      .split("L")
      .map((point) => {
        const [x, y] = point.split(" ").map(Number);
        return Math.hypot(wide.cx - x, y - wide.cy);
      });
    return Math.max(...radii) - Math.min(...radii);
  };
  expect(spread(0)).toBeLessThan(0.3);
  expect(spread(255)).toBeGreaterThan(ring.band * 0.6);
  expect(spread(255)).toBeLessThan(ring.band);
});
