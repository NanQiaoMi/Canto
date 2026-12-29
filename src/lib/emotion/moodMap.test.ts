import { describe, expect, it } from "vitest";
import type { EmotionPoint } from "@/types/emotion";
import {
  coveredShare,
  areaAt,
  areaCentre,
  calmFirst,
  isInside,
  MOOD_AREAS,
  nearestTo,
  neighbour,
  panBy,
  placeCovers,
  songsAlong,
  toScreen,
  toWorld,
  WHOLE_MAP,
  zoomAt,
} from "./moodMap";

const point = (id: string, x: number, y: number): EmotionPoint => ({
  id,
  x,
  y,
  title: id,
  artist: "",
});
const ids = (points: EmotionPoint[]) => points.map(({ id }) => id);
const size = { width: 900, height: 600 };

describe("情感地图", () => {
  it("九片按左低沉右明亮、上有劲下安静分", () => {
    expect(areaAt({ x: 0.9, y: 0.9 }).name).toBe("狂欢");
    expect(areaAt({ x: -0.9, y: -0.9 }).name).toBe("深夜");
    expect(areaAt({ x: 0, y: 0 }).name).toBe("日常");
    for (const area of MOOD_AREAS) expect(areaAt(areaCentre(area))).toBe(area);
  });

  it("放大时鼠标下的那个点不动，屏幕和地图能来回换算", () => {
    const at = { x: 620, y: 180 };
    const before = toWorld(at, WHOLE_MAP, size);
    const view = zoomAt(WHOLE_MAP, 3, at, size);
    expect(toWorld(at, view, size).x).toBeCloseTo(before.x);
    expect(toWorld(at, view, size).y).toBeCloseTo(before.y);
    expect(toScreen(before, view, size).x).toBeCloseTo(at.x);
  });

  it("缩不到比全图小，拖不出边", () => {
    expect(zoomAt(WHOLE_MAP, 0.2, { x: 0, y: 0 }, size).zoom).toBe(1);
    expect(panBy(WHOLE_MAP, 500, 500, size).x).toBeCloseTo(0);
    const far = panBy({ x: 0, y: 0, zoom: 4 }, -99999, 0, size);
    expect(far.x).toBeCloseTo(0.75);
  });

  it("封面不叠，先来的先占", () => {
    const spots = [
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      { x: 41, y: 0 },
      { x: -41, y: 5 },
    ];
    expect([...placeCovers(spots, 40)]).toEqual([spots[0], spots[2], spots[3]]);
  });

  it("圈住的才算", () => {
    const loop = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ];
    expect(isInside({ x: 0.5, y: 0.5 }, loop)).toBe(true);
    expect(isInside({ x: 1.5, y: 0.5 }, loop)).toBe(false);
  });

  it("画线排歌：按线的方向，不重复，太远的不要", () => {
    const points = [
      point("终", 0.9, 0.9),
      point("起", -0.9, -0.9),
      point("中", 0.05, 0),
      point("远", -0.9, 0.9),
    ];
    const line = [
      { x: -1, y: -1 },
      { x: 1, y: 1 },
    ];
    expect(ids(songsAlong(line, points, 10))).toEqual(["起", "中", "终"]);
    expect(ids(songsAlong([...line].reverse(), points, 10))).toEqual(["终", "中", "起"]);
    expect(songsAlong([line[0]], points, 5)).toEqual([]);
  });

  it("找相似由近到远，不含自己；圈出来的从安静到有劲", () => {
    const points = [point("a", 0, 0), point("b", 0.5, 0.4), point("c", 0.1, -0.2)];
    expect(ids(nearestTo(points[0], points, 5))).toEqual(["c", "b"]);
    expect(ids(calmFirst(points))).toEqual(["c", "a", "b"]);
  });

  it("方向键只走那个方向", () => {
    const points = [point("a", 0, 0), point("右", 0.3, 0.05), point("上", 0, 0.4)];
    expect(neighbour(points[0], { x: 1, y: 0 }, points)?.id).toBe("右");
    expect(neighbour(points[0], { x: 0, y: 1 }, points)?.id).toBe("上");
    expect(neighbour(points[0], { x: -1, y: 0 }, points)).toBeNull();
  });
});

describe("区名被封面盖住多少", () => {
  const box = { x: 0, y: 0, width: 100, height: 20 };
  it("没碰到是 0，盖住一半是一半，全盖住是 1", () => {
    expect(coveredShare(box, [{ x: 200, y: 10 }], 50)).toBe(0);
    expect(coveredShare(box, [{ x: 25, y: 10 }], 50)).toBeCloseTo(0.5);
    expect(
      coveredShare(
        box,
        [
          { x: 25, y: 10 },
          { x: 75, y: 10 },
        ],
        50
      )
    ).toBeCloseTo(1);
  });
});
