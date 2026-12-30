/**
 * 一根线刻出封面：线从外圈绕到圆心，等于整首歌从头到尾。
 * 线宽来自封面的明暗，线的抖动来自那一刻的响度。
 *
 * 逐像素算到最近一圈的距离，不逐笔画线：速度只和边长有关，也能脱离画布测试。
 */

/** 封面取样的边长；再大也不会比沟槽更细 */
export const COVER_SAMPLES = 320;
/** 一首歌取多少个响度点 */
export const LOUDNESS_POINTS = 16384;

/** 线宽占一圈的比例 */
const THINNEST = 0.1;
const THICKEST = 0.9;
/** 没有封面时的线宽 */
const PLAIN_DARKNESS = 0.42;
/** 抖动一个来回沿线走多远（以圈距为单位） */
const WAVE_IN_GAPS = 2.6;
/** 明暗相差不到这么多，就当作单色封面 */
const FLAT_BELOW = 0.1;
/** 中间调刻到这个亮度，暗封面也有层次 */
const MIDTONE = 0.46;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/**
 * 封面像素 → 每一点的暗度（0–1）。每张封面单独拉开层次，黑封面也刻得出东西；
 * 整张几乎一个颜色时不硬拉，免得把压缩噪点刻成图案。
 */
export function coverDarkness(pixels: ArrayLike<number>): Float32Array {
  const count = Math.floor(pixels.length / 4);
  const light = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const r = pixels[i * 4];
    const g = pixels[i * 4 + 1];
    const b = pixels[i * 4 + 2];
    // 鲜艳的红、蓝按亮度算很暗，看上去却很亮，所以同时参考最亮的那个通道
    light[i] = Math.max(r * 0.3 + g * 0.59 + b * 0.11, Math.max(r, g, b) * 0.62) / 255;
  }
  const sorted = Float32Array.from(light).sort();
  const at = (share: number) => sorted[Math.min(count - 1, Math.floor(count * share))];
  const spread = at(0.97) - at(0.04);
  if (spread < FLAT_BELOW) {
    const base = at(0.5);
    return light.map((value) => clamp(0.5 - (value - base) / FLAT_BELOW / 2, 0, 1));
  }
  const low = at(0.04);
  const range = spread;
  const middle = clamp((at(0.55) - low) / range, 0.06, 0.9);
  const gamma = Math.log(MIDTONE) / Math.log(middle);
  return light.map((value) => 1 - clamp((value - low) / range, 0, 1) ** gamma);
}

/** 解码后的声音 → 每一小段的峰值（0–255，以整首最响处为满） */
export function loudnessOf(samples: Float32Array, points = LOUDNESS_POINTS): Uint8Array {
  const peaks = new Float32Array(points);
  const step = samples.length / points;
  let loudest = 0;
  for (let i = 0; i < points; i++) {
    const end = Math.min(samples.length, Math.max(Math.floor(i * step) + 1, (i + 1) * step));
    let peak = 0;
    for (let j = Math.floor(i * step); j < end; j++) peak = Math.max(peak, Math.abs(samples[j]));
    peaks[i] = peak;
    loudest = Math.max(loudest, peak);
  }
  if (loudest === 0) return new Uint8Array(points);
  return Uint8Array.from(peaks, (peak) => Math.round((peak / loudest) * 255));
}

export interface EngraveOptions {
  /** 边长（像素） */
  size: number;
  /** 圈与圈的距离（像素） */
  gap: number;
  /** coverDarkness 的结果；没有封面时不传，只刻声音 */
  darkness?: Float32Array | null;
  /** loudnessOf 的结果；拿不到声音时不传，线就是平滑的 */
  loudness?: Uint8Array | null;
}

/** 返回每个像素的墨量（0–255） */
export function engrave({ size, gap, darkness, loudness }: EngraveOptions): Uint8ClampedArray {
  const ink = new Uint8ClampedArray(size * size);
  const center = size / 2;
  const radius = center - 1;
  const side = darkness ? Math.round(Math.sqrt(darkness.length)) : 0;
  const length = (Math.PI * radius * radius) / gap;
  const wave = (Math.PI * 2) / (gap * WAVE_IN_GAPS);

  for (let py = 0; py < size; py++) {
    const y = py + 0.5 - center;
    for (let px = 0; px < size; px++) {
      const x = px + 0.5 - center;
      const r = Math.sqrt(x * x + y * y);
      if (r > radius + 1) continue;
      // 从正上方开始顺时针，转过几分之几圈
      let turn = Math.atan2(y, x) / (Math.PI * 2) + 0.25;
      if (turn < 0) turn += 1;
      const lap = Math.round((radius - r) / gap - turn);
      if (lap < 0) continue;
      const line = radius - (lap + turn) * gap;
      if (line < 0) continue;

      let dark = PLAIN_DARKNESS;
      if (darkness) {
        // 取线心上的明暗，不取像素自己的，线的两边才平行
        const pull = r > 0.5 ? line / r : 1;
        const u = clamp(Math.floor(((x * pull) / radius + 1) * 0.5 * side), 0, side - 1);
        const v = clamp(Math.floor(((y * pull) / radius + 1) * 0.5 * side), 0, side - 1);
        dark = darkness[v * side + u];
      }
      const width = gap * (THINNEST + (THICKEST - THINNEST) * dark);

      let sway = 0;
      if (loudness) {
        const along = Math.PI * (radius * radius - line * line);
        const share = along / gap / length;
        const loud =
          loudness[Math.min(loudness.length - 1, Math.floor(share * loudness.length))] / 255;
        // 只在两圈之间的空白里抖，不会撞上隔壁那圈
        sway = Math.sin((along / gap) * wave) * loud * loud * (gap - width) * 0.45;
      }
      const cover = width / 2 - Math.abs(r - line - sway) + 0.5;
      if (cover > 0) ink[py * size + px] = Math.min(1, cover) * 255;
    }
  }
  return ink;
}

/** 边长 → 圈距：小唱片少刻几圈，免得糊成一片 */
export const gapFor = (cssSize: number) => clamp(cssSize / 175, 2.2, 5.2);

/** 再大的屏幕也只刻到这么细 */
const MAX_PIXELS = 1600;

/** 页面上这么宽的唱片该刻多大（实际像素） */
export function discSizeFor(cssSize: number, pixelRatio: number): { size: number; gap: number } {
  const size = Math.min(MAX_PIXELS, Math.round((cssSize * pixelRatio) / 8) * 8);
  return { size, gap: (gapFor(cssSize) * size) / cssSize };
}
