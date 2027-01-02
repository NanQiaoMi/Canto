/**
 * 把唱片上那根线拉直：整首歌像歌词一样分行排开，线抖得越大声音越响。
 * 没有歌词时画在播放页右边（components/paper/SongGroove.tsx），全屏歌词用同一份响度画成圈（rings.ts）。
 */

export interface Groove {
  /** 每一小段有多响（0–255，以整首里响的地方为满） */
  levels: Uint8Array;
  /** 秒，按真正解出来的声音算 */
  duration: number;
}

/** 整首歌取多少个点：约等于一屏所有行加起来的像素 */
export const GROOVE_POINTS = 4096;
/** 正在放的那一行是别的行的几倍高 */
const NOW_SCALE = 1.75;
/** 最后一行至少有这么长，不留一截线头 */
const SHORTEST_TAIL = 0.3;
const MAX_ROWS = 12;

/**
 * 刻唱片用的是峰值；这里用平均响度，压得很满的歌也看得出起伏。
 * 以第 99 百分位为满，一声爆音不会把整首压平。
 */
export function grooveOf(samples: Float32Array, rate: number, points = GROOVE_POINTS): Groove {
  const count = Math.max(1, Math.min(points, samples.length));
  const step = samples.length / count;
  const energy = Float32Array.from({ length: count }, (_, i) => {
    const from = Math.floor(i * step);
    const to = Math.min(samples.length, Math.max(from + 1, Math.floor((i + 1) * step)));
    let sum = 0;
    for (let j = from; j < to; j++) sum += samples[j] * samples[j];
    return to > from ? Math.sqrt(sum / (to - from)) : 0;
  });
  const sorted = Float32Array.from(energy).sort();
  const full = sorted[Math.floor((count - 1) * 0.99)] || sorted[count - 1];
  return {
    levels: Uint8Array.from(energy, (value) =>
      full > 0 ? Math.round(Math.min(1, value / full) * 255) : 0
    ),
    duration: samples.length / rate,
  };
}

/** 一行放多少秒：先找 5 的倍数，找不到再按整秒，最后一行不能太短 */
export function secondsPerRow(duration: number, maxRows: number): number {
  for (const unit of [5, 1]) {
    for (let seconds = unit; duration / seconds > maxRows * 0.6; seconds += unit) {
      const rows = duration / seconds;
      const tail = rows % 1;
      if (Math.ceil(rows) <= maxRows && (tail >= SHORTEST_TAIL || tail < 0.001)) return seconds;
    }
  }
  return Math.max(1, Math.ceil(duration / maxRows));
}

export interface GrooveRow {
  from: number;
  to: number;
  top: number;
  height: number;
  /** 占整行宽度的几分之几；只有最后一行会短 */
  share: number;
  isNow: boolean;
}

export interface GrooveSpace {
  height: number;
  /** 一行至少、至多多高 */
  minRow: number;
  maxRow: number;
}

/** 整首歌排成一屏，正在放的那一行放大 */
export function layoutRows(duration: number, time: number, space: GrooveSpace): GrooveRow[] {
  if (duration <= 0 || space.height <= 0) return [];
  const extra = NOW_SCALE - 1;
  const fits = Math.floor(space.height / space.minRow - extra);
  const seconds = secondsPerRow(duration, Math.max(2, Math.min(MAX_ROWS, fits)));
  const count = Math.ceil(duration / seconds);
  const now = Math.max(0, Math.min(count - 1, Math.floor(time / seconds)));
  const height = Math.min(space.maxRow, space.height / (count + extra));
  let top = (space.height - height * (count + extra)) / 2;
  return Array.from({ length: count }, (_, i) => {
    const from = i * seconds;
    const to = Math.min(duration, from + seconds);
    const row = {
      from,
      to,
      top,
      height: height * (i === now ? NOW_SCALE : 1),
      share: (to - from) / seconds,
      isNow: i === now,
    };
    top += row.height;
    return row;
  });
}

/** 点在第几行、横着几分之几的地方，是歌的第几秒。出了边就按最近的地方算。 */
export function timeInRows(rows: GrooveRow[], x: number, y: number, width: number): number {
  const row = rows.find((item) => y < item.top + item.height) ?? rows[rows.length - 1];
  if (!row || width <= 0) return 0;
  return row.from + Math.max(0, Math.min(1, x / (width * row.share))) * (row.to - row.from);
}

/** 这一小段平均有多响（0–1） */
export function levelBetween({ levels, duration }: Groove, from: number, to: number): number {
  const low = Math.max(
    0,
    Math.min(levels.length - 1, Math.floor((from / duration) * levels.length))
  );
  const high = Math.max(
    low + 1,
    Math.min(levels.length, Math.ceil((to / duration) * levels.length))
  );
  let sum = 0;
  for (let i = low; i < high; i++) sum += levels[i];
  return sum / (high - low) / 255;
}

/** 一段歌 → 一根抖动的线（SVG path，中线在 y = 0） */
export function groovePath(
  groove: Groove,
  { from, to }: { from: number; to: number },
  width: number,
  swing: number,
  wave: number
): string {
  const perPixel = (to - from) / width;
  const level = (seconds: number) =>
    levelBetween(groove, seconds - perPixel * 0.7, seconds + perPixel * 0.7);
  const steps = Math.max(1, Math.ceil(width / 0.6));
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const x = (i / steps) * width;
    const y = -Math.sin((x / wave) * Math.PI * 2) * level(from + x * perPixel) ** 1.25 * swing;
    return `${x.toFixed(1)} ${y.toFixed(1)}`;
  });
  return `M${points.join("L")}`;
}
