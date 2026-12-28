/**
 * 封面 → 色块与专色（docs/nbl/DESIGN.md「纸与墨」）。
 *
 * 封面只决定色相，亮度由规则定死，所以字压在上面永远看得清：
 * 231 张真实封面里，墨字压色块最低 4.8，白天白字压专色最低 4.9。
 */
export type Rgb = [number, number, number];

export interface CoverInk {
  /** 平均鲜艳程度；接近 0 是黑白封面 */
  vivid: number;
  /** 主色相，0–360 */
  hue: number;
}

export interface InkPalette {
  field: Rgb;
  spotDay: Rgb;
  spotNight: Rgb;
}

const TERRACOTTA: Rgb = [217, 119, 87];
const TERRACOTTA_HUE = 40;
/** 低于它当作黑白封面，用品牌陶土橙 */
const GREY_BELOW = 0.004;
const BINS = 36;
/** 主题色的解码图最大 150px，每 4 个像素取 1 个已足够稳定 */
const SAMPLE_STEP = 4;

const toLinear = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const toGamma = (c: number) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const radians = (h: number) => (h * Math.PI) / 180;
const degrees = (y: number, x: number) => ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;

/** sRGB → OKLCH */
export function toLch(red: number, green: number, blue: number): [number, number, number] {
  const r = toLinear(red);
  const g = toLinear(green);
  const b = toLinear(blue);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), degrees(B, A)];
}

/** OKLCH → sRGB；超出屏幕能显示的范围时降低浓度，亮度不变 */
export function toRgb(lightness: number, chroma: number, hue: number): Rgb {
  for (let c = chroma; ; c -= 0.004) {
    const a = c * Math.cos(radians(hue));
    const b = c * Math.sin(radians(hue));
    const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const v = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
    if (c <= 0 || v.every((x) => x > -0.0005 && x < 1.0005)) {
      return v.map((x) => Math.round(toGamma(Math.min(1, Math.max(0, x))))) as Rgb;
    }
  }
}

function luminance([r, g, b]: Rgb): number {
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/** WCAG 对比度 */
export function contrast(a: Rgb, b: Rgb): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** 统计封面的色相：越鲜艳、越不靠近黑白两端的像素，说话越算数 */
export function readCoverInk(pixels: ArrayLike<number>): CoverInk {
  const bins = Array.from({ length: BINS }, () => ({ weight: 0, x: 0, y: 0 }));
  let total = 0;
  let count = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4 * SAMPLE_STEP) {
    if (pixels[i + 3] < 128) continue;
    count += 1;
    const [L, C, H] = toLch(pixels[i], pixels[i + 1], pixels[i + 2]);
    const weight = Math.max(0, C - 0.03) * (L > 0.12 && L < 0.97 ? 1 : 0.2);
    if (weight === 0) continue;
    total += weight;
    const bin = bins[Math.floor(H / 10) % BINS];
    bin.weight += weight;
    bin.x += weight * Math.cos(radians(H));
    bin.y += weight * Math.sin(radians(H));
  }
  if (count === 0 || total === 0) return { vivid: 0, hue: TERRACOTTA_HUE };

  const at = (i: number) => bins[(i + BINS) % BINS];
  const scores = bins.map((b, i) => at(i - 1).weight * 0.6 + b.weight + at(i + 1).weight * 0.6);
  const top = scores.indexOf(Math.max(...scores));
  const near = [at(top - 1), at(top), at(top + 1)];
  const sum = (key: "x" | "y") => near.reduce((acc, b) => acc + b[key], 0);
  return { vivid: total / count, hue: degrees(sum("y"), sum("x")) };
}

/** 这个色相最鲜艳的亮度，限制在墨字看得清的范围里 */
function fieldOf(hue: number): Rgb {
  let best = TERRACOTTA;
  let bestChroma = 0;
  for (let L = 0.64; L <= 0.861; L += 0.02) {
    const rgb = toRgb(L, 0.19, hue);
    const chroma = toLch(...rgb)[1];
    if (chroma > bestChroma + 0.004) {
      bestChroma = chroma;
      best = rgb;
    }
  }
  return best;
}

export function inkPalette(ink: CoverInk | null): InkPalette {
  const isGrey = !ink || ink.vivid < GREY_BELOW;
  const hue = isGrey ? TERRACOTTA_HUE : ink.hue;
  return {
    field: isGrey ? TERRACOTTA : fieldOf(hue),
    spotDay: toRgb(0.53, 0.19, hue),
    spotNight: toRgb(0.78, 0.15, hue),
  };
}
