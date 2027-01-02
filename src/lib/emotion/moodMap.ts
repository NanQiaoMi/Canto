import type { EmotionPoint } from "@/types/emotion";

/** 情绪矩阵的地图：横向 -1 低沉到 1 明亮，纵向 -1 安静到 1 有劲。这里只有算法，不碰界面 */
export interface Spot {
  x: number;
  y: number;
}

export interface MoodArea {
  id: string;
  /** 默认名字，用户可以改 */
  name: string;
  column: 0 | 1 | 2;
  /** 0 是最上面（有劲）那一排 */
  row: 0 | 1 | 2;
}

/** 九片，从左上到右下 */
export const MOOD_AREAS: MoodArea[] = [
  "发泄",
  "上头",
  "狂欢",
  "心事",
  "日常",
  "晴天",
  "深夜",
  "发呆",
  "午后",
].map((name, index) => ({
  id: `area-${index}`,
  name,
  column: (index % 3) as 0 | 1 | 2,
  row: Math.floor(index / 3) as 0 | 1 | 2,
}));

const third = (value: number) => (value < -1 / 3 ? 0 : value > 1 / 3 ? 2 : 1);

export const areaAt = ({ x, y }: Spot): MoodArea => MOOD_AREAS[(2 - third(y)) * 3 + third(x)];

/** 一片的中心 */
export const areaCentre = ({ column, row }: MoodArea): Spot => ({
  x: ((column - 1) * 2) / 3,
  y: ((1 - row) * 2) / 3,
});

/* ---- 视野：放大几倍，看着哪里 ---- */

export interface MapView extends Spot {
  zoom: number;
}
export interface MapSize {
  width: number;
  height: number;
}
export const WHOLE_MAP: MapView = { x: 0, y: 0, zoom: 1 };
export const MAX_ZOOM = 12;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** 一个单位（半张地图）有多少像素；四周留白，窄屏少留一点 */
const unitOf = ({ width, height }: MapSize) => {
  const padding = clamp(width * 0.09, 34, 56);
  return { x: Math.max(1, width / 2 - padding), y: Math.max(1, height / 2 - 36) };
};

export function toScreen(spot: Spot, view: MapView, size: MapSize): Spot {
  const unit = unitOf(size);
  return {
    x: size.width / 2 + (spot.x - view.x) * unit.x * view.zoom,
    y: size.height / 2 - (spot.y - view.y) * unit.y * view.zoom,
  };
}

export function toWorld(at: Spot, view: MapView, size: MapSize): Spot {
  const unit = unitOf(size);
  return {
    x: view.x + (at.x - size.width / 2) / (unit.x * view.zoom),
    y: view.y - (at.y - size.height / 2) / (unit.y * view.zoom),
  };
}

/** 不放大时正好是全图；放大后最多看到边上 */
export function keepInside({ x, y, zoom }: MapView): MapView {
  const next = clamp(zoom, 1, MAX_ZOOM);
  const reach = 1 - 1 / next;
  return { zoom: next, x: clamp(x, -reach, reach), y: clamp(y, -reach, reach) };
}

/** 放大缩小时，at 那个点留在原处 */
export function zoomAt(view: MapView, factor: number, at: Spot, size: MapSize): MapView {
  const held = toWorld(at, view, size);
  const zoom = clamp(view.zoom * factor, 1, MAX_ZOOM);
  const moved = toWorld(at, { ...view, zoom }, size);
  return keepInside({ zoom, x: view.x + held.x - moved.x, y: view.y + held.y - moved.y });
}

export function panBy(view: MapView, dx: number, dy: number, size: MapSize): MapView {
  const unit = unitOf(size);
  return keepInside({
    ...view,
    x: view.x - dx / (unit.x * view.zoom),
    y: view.y + dy / (unit.y * view.zoom),
  });
}

/* ---- 哪些歌露出封面 ---- */

/** 同一首歌每次都算出同一个数 */
export const seedOf = (text: string): number =>
  Array.from(text).reduce((hash, char) => (hash * 31 + char.codePointAt(0)!) >>> 0, 7);

/**
 * 封面不许叠在一起：按 rank 小的先占位，抢不到的只画成点，放大后自然露出来。
 * 只和相对位置有关，拖动地图时不会闪。
 */
export function placeCovers<T extends Spot>(spots: T[], side: number): Set<T> {
  const placed = new Set<T>();
  const cells = new Map<string, T[]>();
  for (const spot of spots) {
    const column = Math.floor(spot.x / side);
    const row = Math.floor(spot.y / side);
    let isTaken = false;
    for (let i = -1; i <= 1 && !isTaken; i++) {
      for (let j = -1; j <= 1 && !isTaken; j++) {
        isTaken = (cells.get(`${column + i},${row + j}`) ?? []).some(
          (other) => Math.abs(other.x - spot.x) < side && Math.abs(other.y - spot.y) < side
        );
      }
    }
    if (isTaken) continue;
    placed.add(spot);
    const key = `${column},${row}`;
    cells.set(key, [...(cells.get(key) ?? []), spot]);
  }
  return placed;
}

/* ---- 挑歌 ---- */

export function isInside(spot: Spot, loop: Spot[]): boolean {
  let inside = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const a = loop[i];
    const b = loop[j];
    if (a.y > spot.y !== b.y > spot.y) {
      if (spot.x < ((b.x - a.x) * (spot.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    }
  }
  return inside;
}

/** 从安静到有劲 */
export const calmFirst = (points: EmotionPoint[]): EmotionPoint[] =>
  [...points].sort((a, b) => a.y - b.y || a.x - b.x);

export const nearestTo = (target: EmotionPoint, points: EmotionPoint[], count: number) =>
  points
    .filter(({ id }) => id !== target.id)
    .map((point) => ({ point, away: Math.hypot(point.x - target.x, point.y - target.y) }))
    .sort((a, b) => a.away - b.away)
    .slice(0, count)
    .map(({ point }) => point);

/** 离线这么远就不算在线上（半张图是 1） */
const LINE_REACH = 0.3;

/** 沿着线均匀走 count 步，每一步拿最近的一首；一首只用一次，附近没歌的那一步跳过 */
export function songsAlong(line: Spot[], points: EmotionPoint[], count: number): EmotionPoint[] {
  if (line.length < 2 || count < 1) return [];
  const lengths = [0];
  for (let i = 1; i < line.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y));
  }
  const total = lengths[lengths.length - 1];
  const left = new Set(points);
  const picked: EmotionPoint[] = [];
  let segment = 1;
  for (let step = 0; step < count; step++) {
    const at = count === 1 ? 0 : (total * step) / (count - 1);
    while (segment < line.length - 1 && lengths[segment] < at) segment++;
    const [a, b] = [line[segment - 1], line[segment]];
    const span = lengths[segment] - lengths[segment - 1];
    const part = span > 0 ? clamp((at - lengths[segment - 1]) / span, 0, 1) : 0;
    const here = { x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part };
    let best: EmotionPoint | null = null;
    let bestAway = LINE_REACH;
    for (const point of left) {
      const away = Math.hypot(point.x - here.x, point.y - here.y);
      if (away < bestAway) [best, bestAway] = [point, away];
    }
    if (!best) continue;
    left.delete(best);
    picked.push(best);
  }
  return picked;
}

/** 方向键走到那个方向上最近的一首 */
export function neighbour(
  from: Spot & { id?: string },
  direction: Spot,
  points: EmotionPoint[]
): EmotionPoint | null {
  let best: EmotionPoint | null = null;
  let bestCost = Infinity;
  for (const point of points) {
    if (point.id === from.id) continue;
    const dx = point.x - from.x;
    const dy = point.y - from.y;
    const along = dx * direction.x + dy * direction.y;
    const across = Math.abs(dx * direction.y - dy * direction.x);
    if (along <= 0 || across > along * 2) continue;
    const cost = along + across * 1.5;
    if (cost < bestCost) [best, bestCost] = [point, cost];
  }
  return best;
}

/** 一块字被封面盖住了几成。封面互不重叠，面积直接相加 */
export function coveredShare(
  box: Spot & { width: number; height: number },
  covers: Spot[],
  side: number
): number {
  const overlap = (from: number, size: number, centre: number) =>
    Math.max(0, Math.min(from + size, centre + side / 2) - Math.max(from, centre - side / 2));
  const area = covers.reduce(
    (sum, { x, y }) => sum + overlap(box.x, box.width, x) * overlap(box.y, box.height, y),
    0
  );
  return area / (box.width * box.height || 1);
}
