import { levelBetween, type Groove } from "./groove";

/**
 * 唱片的纹路往外长：整首歌绕着唱片排成一圈一圈，从最外圈往里放。
 * 没有歌词时铺在全屏歌词左边（components/lyrics/GrooveRings.tsx）。
 *
 * 角度从圆心正左方算起，往下为正（弧度）；每一圈都是从上到下放。
 */

/** 正在放的那一圈占几圈的位置 */
const NOW_SCALE = 2.1;
const MAX_RINGS = 12;
const MIN_RINGS = 3;
/** 一圈至少占这么宽，手指点得准 */
const MIN_BAND = 44;
/** 短歌不硬凑圈数 */
const MIN_SECONDS = 8;
/** 线抖一个来回沿线走多远 */
const WAVE = 6.5;
const STEP = 0.7;
/** 离圆心正上方、正下方留一点，也离右边屏幕留一点 */
const EDGE = 10;

export interface RingSpace {
  width: number;
  height: number;
  /** 圆心；窄屏上在屏幕外面 */
  cx: number;
  cy: number;
  /** 最里圈到圆心的距离，里面留给唱片 */
  inner: number;
}

export interface Ring {
  from: number;
  to: number;
  radius: number;
  /** 这一圈占多宽 */
  band: number;
  /** 露在屏幕里的那段弧，从上到下 */
  start: number;
  end: number;
  /** 线分多少段、抖多少下；放大缩小时不变，才能平滑地变过去 */
  steps: number;
  waves: number;
  isNow: boolean;
}

/** 从外往里排每一圈的位置；now 为 -1 时每圈一样宽 */
function arcs({ width, height, cx, cy, inner }: RingSpace, count: number, now: number) {
  const band = (cx - inner) / (count + (now < 0 ? 0 : NOW_SCALE - 1));
  let outside = cx;
  return Array.from({ length: count }, (_, i) => {
    const own = i === now ? band * NOW_SCALE : band;
    const radius = outside - own / 2;
    outside -= own;
    const side = Math.acos(Math.max(0, Math.min(1, (cx - width + EDGE) / radius)));
    return {
      radius,
      band: own,
      start: Math.max(-side, -Math.asin(Math.min(1, cy / radius))),
      end: Math.min(side, Math.asin(Math.min(1, (height - cy) / radius))),
    };
  });
}

/** 整首歌排成几圈，线的粗密处处一样；正在放的那一圈放宽，每圈从哪放到哪不跟着变 */
export function layoutRings(duration: number, time: number, space: RingSpace): Ring[] {
  const room = space.cx - space.inner;
  if (duration <= 0 || space.height <= 0 || room < MIN_BAND) return [];
  const fits = Math.min(MAX_RINGS, room / MIN_BAND - (NOW_SCALE - 1), duration / MIN_SECONDS);
  const count = Math.max(MIN_RINGS, Math.floor(fits));
  const lengths = arcs(space, count, -1).map(({ radius, start, end }) => radius * (end - start));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  let sum = 0;
  const ends = lengths.map((length, i) => {
    sum += length;
    return i === count - 1 ? duration : (sum / total) * duration;
  });
  const passed = ends.findIndex((end) => time < end);
  const now = passed < 0 ? count - 1 : passed;
  return arcs(space, count, now).map((arc, i) => ({
    ...arc,
    from: i === 0 ? 0 : ends[i - 1],
    to: ends[i],
    steps: Math.max(1, Math.ceil(lengths[i] / STEP)),
    waves: Math.max(1, Math.round(lengths[i] / WAVE)),
    isNow: i === now,
  }));
}

/** 一圈 → 一根抖动的弧线（SVG path） */
export function ringPath(groove: Groove, ring: Ring, { cx, cy }: RingSpace): string {
  const { from, to, start, end, steps } = ring;
  const seconds = (to - from) / steps;
  const swing = ring.band * (ring.isNow ? 0.4 : 0.36);
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const share = i / steps;
    const at = from + share * (to - from);
    const loud = levelBetween(groove, at - seconds, at + seconds) ** 1.25;
    const radius = ring.radius + Math.sin(share * ring.waves * Math.PI * 2) * loud * swing;
    const angle = start + share * (end - start);
    return `${(cx - Math.cos(angle) * radius).toFixed(1)} ${(cy + Math.sin(angle) * radius).toFixed(1)}`;
  });
  return `M${points.join("L")}`;
}

/** 放到这一圈的什么角度；没放到停在开头，放过了停在末尾 */
export function angleAt(ring: Ring, time: number): number {
  const share = Math.max(0, Math.min(1, (time - ring.from) / (ring.to - ring.from)));
  return ring.start + share * (ring.end - ring.start);
}

/** 点在哪一秒；不在线旁边就是 null */
export function timeAtPoint(
  rings: Ring[],
  { cx, cy }: RingSpace,
  x: number,
  y: number
): number | null {
  const radius = Math.hypot(cx - x, y - cy);
  const ring = rings.find((item) => Math.abs(item.radius - radius) <= item.band / 2);
  if (!ring) return null;
  const raw = Math.atan2(y - cy, cx - x);
  const slack = EDGE / ring.radius;
  if (raw < ring.start - slack || raw > ring.end + slack) return null;
  const angle = Math.max(ring.start, Math.min(ring.end, raw));
  const share = (angle - ring.start) / (ring.end - ring.start);
  return ring.from + share * (ring.to - ring.from);
}
