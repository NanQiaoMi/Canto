/**
 * 没有封面的歌：按歌名和歌手算出一幅图案，再交给 engrave.ts 刻。
 * 只用名字算，不用随机数，所以同一首歌永远是同一张。
 */

/** 图案的边长。都是大块面，不需要封面那么细 */
export const PATTERN_SIDE = 200;
/** 图案里亮处和暗处的深浅：留一点线，不全黑也不全空 */
const LIGHT = 0.12;
const DARK = 0.86;
/** 边缘过渡的宽度（以半径为 1） */
const EDGE = 0.03;

/** 拿来算图案的名字；换一种写法（空格、大小写）还是同一张 */
export const discName = (song: { title?: string; artist?: string }): string =>
  [song.title, song.artist]
    .map((text) => (text ?? "").trim().toLowerCase())
    .join("\n")
    .trim();

/** 名字 → 一串固定的小数（0–1） */
function numbersOf(name: string): () => number {
  let state = 2166136261;
  for (let i = 0; i < name.length; i++) {
    state = Math.imul(state ^ name.charCodeAt(i), 16777619);
  }
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 一种图案：给一点的位置，返回离边界多远，正数在图形里面 */
type Shape = (x: number, y: number, r: number, angle: number) => number;

const TURN = Math.PI * 2;
const between = (next: () => number, low: number, high: number) => low + next() * (high - low);

/** 花瓣：几片叶子围着圆心 */
function petals(next: () => number): Shape {
  const count = 3 + Math.floor(next() * 6);
  const start = next() * TURN;
  const reach = between(next, 0.2, 0.34);
  const twist = between(next, -1.6, 1.6);
  return (_x, _y, r, angle) => 0.56 + reach * Math.cos(count * angle + start + twist * r) - r;
}

/** 旋臂：从圆心甩出去的几道 */
function arms(next: () => number): Shape {
  const count = 2 + Math.floor(next() * 5);
  const start = next() * TURN;
  const twist = between(next, 3, 8) * (next() < 0.5 ? -1 : 1);
  return (_x, _y, r, angle) => (Math.sin(count * angle + start + twist * r) * r) / count;
}

/** 波纹：平行的起伏，方向每首不同 */
function waves(next: () => number): Shape {
  const angle = next() * Math.PI;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const count = between(next, 4, 8);
  const swing = between(next, 0.06, 0.2);
  const bends = between(next, 2, 5);
  const start = next() * TURN;
  return (x, y) => {
    const along = x * cos + y * sin;
    const across = y * cos - x * sin + swing * Math.sin(along * bends + start);
    return Math.sin(across * count + start) / count;
  };
}

/** 叠圆：几个偏心的圆，重叠处反过来 */
function circles(next: () => number): Shape {
  const all = Array.from({ length: 3 + Math.floor(next() * 3) }, () => {
    const angle = next() * TURN;
    const away = between(next, 0.15, 0.6);
    return {
      x: Math.cos(angle) * away,
      y: Math.sin(angle) * away,
      size: between(next, 0.28, 0.62),
    };
  });
  return (x, y) => {
    let inside = -1;
    for (const circle of all) {
      const depth = circle.size - Math.hypot(x - circle.x, y - circle.y);
      inside = Math.sign(-inside * depth) * Math.min(Math.abs(inside), Math.abs(depth));
    }
    return inside;
  };
}

const SHAPES = [petals, arms, waves, circles];

/** 名字 → 每一点的暗度（0–1），格式和 coverDarkness 一样 */
export function patternDarkness(name: string, side = PATTERN_SIDE): Float32Array {
  const next = numbersOf(name);
  const shape = SHAPES[Math.floor(next() * SHAPES.length)](next);
  const isFlipped = next() < 0.5;
  const darkness = new Float32Array(side * side);
  for (let py = 0; py < side; py++) {
    const y = ((py + 0.5) / side) * 2 - 1;
    for (let px = 0; px < side; px++) {
      const x = ((px + 0.5) / side) * 2 - 1;
      const depth = shape(x, y, Math.hypot(x, y), Math.atan2(y, x));
      const share = Math.min(1, Math.max(0, depth / EDGE / 2 + 0.5));
      darkness[py * side + px] = LIGHT + (DARK - LIGHT) * (isFlipped ? 1 - share : share);
    }
  }
  return darkness;
}
