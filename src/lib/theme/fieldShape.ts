export type Point = readonly [x: number, y: number];

export const toPolygon = (points: readonly Point[]) =>
  `polygon(${points.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(", ")})`;

/**
 * 首页斜带的四个角，按「左上、右上、右下、左下」排：
 * 斜带的上沿变成色块的左边，下沿变成右边，于是切换时像一扇门推开。
 */
export function bandCorners(
  [x, y]: Point,
  length: number,
  thickness: number,
  radians: number
): Point[] {
  const along: Point = [(Math.cos(radians) * length) / 2, (Math.sin(radians) * length) / 2];
  const across: Point = [(-Math.sin(radians) * thickness) / 2, (Math.cos(radians) * thickness) / 2];
  const at = (a: number, b: number): Point => [
    x + along[0] * a + across[0] * b,
    y + along[1] * a + across[1] * b,
  ];
  return [at(1, -1), at(1, 1), at(-1, 1), at(-1, -1)];
}

/** 读出画面上那块颜色现在的形状和颜色，坐标以窗口左上角为原点 */
export function readFieldShape(el: HTMLElement): { clip: string; color: string } {
  const { transform, clipPath, backgroundColor } = getComputedStyle(el);
  const box = el.getBoundingClientRect();
  if (transform && transform !== "none") {
    const { a, b } = new DOMMatrixReadOnly(transform);
    const center: Point = [box.left + box.width / 2, box.top + box.height / 2];
    const corners = bandCorners(center, el.offsetWidth, el.offsetHeight, Math.atan2(b, a));
    return { clip: toPolygon(corners), color: backgroundColor };
  }
  if (clipPath.startsWith("polygon")) return { clip: clipPath, color: backgroundColor };
  // 铺满整屏：右边仍留着斜度，斜边一直推到屏幕外
  const lean = box.height * 0.22;
  return {
    clip: toPolygon([
      [0, 0],
      [box.width + lean, 0],
      [box.width, box.height],
      [0, box.height],
    ]),
    color: backgroundColor,
  };
}
