/** 睡眠定时的唱片：一圈 5 分钟，从中间往外数。时间过去，最外面的一圈先短、再没 */

export const RING_MINUTES = 5;
export const RING_COUNT = 24;
export const MAX_MINUTES = RING_MINUTES * RING_COUNT;

/** 画在 100×100 里 */
export const LABEL_RADIUS = 21;
const EDGE_RADIUS = 49;
const STEP = (EDGE_RADIUS - LABEL_RADIUS) / RING_COUNT;

export const ringRadius = (index: number) => LABEL_RADIUS + (index + 0.5) * STEP;

/** 每一圈还剩几成：1 是满的，0 是没了 */
export const ringShares = (seconds: number): number[] =>
  Array.from({ length: RING_COUNT }, (_, index) =>
    Math.max(0, Math.min(1, seconds / 60 / RING_MINUTES - index))
  );

/** 手指离中心多远，就是放到第几圈。distance 是占半径的几成 */
export const minutesAt = (distance: number): number => {
  const ring = Math.ceil((distance * 50 - LABEL_RADIUS) / STEP);
  return Math.max(1, Math.min(RING_COUNT, ring)) * RING_MINUTES;
};

/** 填的数：取整，至少 1 分钟；不是数就不算 */
export const readMinutes = (text: string): number | null => {
  const value = Math.round(Number(text));
  return text.trim() && Number.isFinite(value) && value >= 1 ? Math.min(value, 24 * 60) : null;
};
