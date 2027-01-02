/** 均衡器画成一段放大的唱片沟槽：中间那条是音色曲线，两边的线跟着它弯，越远越平 */
export const EDGE = 46;
export const PAD = 22;
const SIDE_LINES = 15;
/** 上下各留一点，拉到 ±12 时圆点也不碰到字 */
const RANGE = 14;

export interface GroovePath {
  d: string;
  width: number;
  opacity: number;
}

export interface Groove {
  curve: string;
  lines: GroovePath[];
  x: (band: number) => number;
  y: (gain: number) => number;
}

/** 过每个频点的平滑曲线（Catmull-Rom） */
export function gainAt(gains: number[], position: number): number {
  const last = gains.length - 1;
  const clamped = Math.max(0, Math.min(last, position));
  const i = Math.min(last - 1, Math.floor(clamped));
  const f = clamped - i;
  const g = (index: number) => gains[Math.max(0, Math.min(last, index))];
  const [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
  return (
    0.5 *
    (2 * b +
      (c - a) * f +
      (2 * a - 5 * b + 4 * c - d) * f * f +
      (3 * b - a - 3 * c + d) * f * f * f)
  );
}

export function buildGroove(gains: number[], width: number, height: number): Groove {
  const last = gains.length - 1;
  const middle = height / 2;
  const half = height / 2 - EDGE;
  const unit = half / RANGE;
  const span = width - PAD * 2;
  const xs = Array.from({ length: Math.ceil(width / 6) + 1 }, (_, i) => Math.min(width, i * 6));
  const heights = xs.map((x) => gainAt(gains, ((x - PAD) / span) * last) * unit);
  const trace = (offset: number, bend: number) =>
    xs
      .map((x, i) => `${i ? "L" : "M"}${x} ${(middle + offset - heights[i] * bend).toFixed(1)}`)
      .join("");

  const lines: GroovePath[] = [];
  for (let n = -SIDE_LINES; n <= SIDE_LINES; n++) {
    if (n === 0) continue;
    const far = Math.abs(n) / SIDE_LINES;
    lines.push({
      d: trace((n * half) / SIDE_LINES, Math.exp(-far * far * 3.2) * (1 - far * 0.35)),
      width: 1.1 + 2.6 * (1 - far),
      opacity: 0.9 - 0.55 * far,
    });
  }
  return {
    curve: trace(0, 1),
    lines,
    x: (band) => PAD + (span * band) / last,
    y: (gain) => middle - gain * unit,
  };
}

/**
 * 正在放的声音：横轴和滑杆同一把尺（每格一个八度），声音越大越高。
 * data 是 AnalyserNode 给的 0–255，每格宽 sampleRate / 2 / data.length 赫兹。
 */
export function buildLevel(
  data: Uint8Array,
  sampleRate: number,
  width: number,
  height: number
): string {
  const perBin = sampleRate / 2 / data.length;
  const span = width - PAD * 2;
  const bottom = height - EDGE;
  const tall = height - EDGE * 2;
  const binAt = (x: number) => (32 * 2 ** (((x - PAD) / span) * 9)) / perBin;
  let d = `M0 ${bottom}`;
  for (let x = 0; x <= width + 7; x += 8) {
    const bin = binAt(x);
    const i = Math.min(data.length - 1, Math.floor(bin));
    const next = data[Math.min(data.length - 1, i + 1)];
    let value = data[i] + (next - data[i]) * Math.min(1, bin - i);
    // 高频一步跨过好几格，取里面最响的，不漏掉尖峰
    const end = Math.min(data.length, binAt(x + 8));
    for (let k = i + 1; k < end; k++) value = Math.max(value, data[k]);
    d += `L${Math.min(x, width)} ${(bottom - (value / 255) * tall).toFixed(1)}`;
  }
  return `${d}L${width} ${bottom}Z`;
}
