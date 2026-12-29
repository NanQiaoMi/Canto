/**
 * 一层书脊合起来的一幅画：沟槽和唱片一样是弧线，圆心在架子下面很远的地方，
 * 线的粗细就是封面的明暗。每条书脊只露自己那一条。
 */
import { coverDarkness } from "./engrave";

/** 弧线的圆心离画的顶边有几个画高 */
const CENTRE = 3.2;
const THINNEST = 0.04;
const THICKEST = 0.96;
/** 画的上面这一截多半被名字盖住，主体不要落在这里 */
const HIDDEN = 0.25;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export interface Darkness {
  values: Float32Array;
  width: number;
  height: number;
}

/** 从正方形封面里裁出一条横幅（或竖条）。竖着挑内容最多的一段，横着取中间 */
export function cropForSpines(pixels: ArrayLike<number>, side: number, ratio: number): Darkness {
  const width = ratio < 1 ? Math.max(1, Math.round(side * ratio)) : side;
  const height = ratio < 1 ? side : Math.max(1, Math.round(side / ratio));
  const left = Math.floor((side - width) / 2);
  const light = (x: number, y: number) => {
    const i = (y * side + x) * 4;
    return pixels[i] * 0.3 + pixels[i + 1] * 0.59 + pixels[i + 2] * 0.11;
  };
  const detail = Array.from({ length: side }, (_, y) => {
    let sum = 0;
    for (let x = 0; x < side - 2; x += 2) {
      sum += Math.abs(light(x, y) - light(x + 2, y));
      sum += Math.abs(light(x, y) - light(x, Math.min(side - 1, y + 2)));
    }
    return sum;
  });
  const hidden = Math.floor(height * HIDDEN);
  let top = Math.floor((side - height) / 2);
  let most = -1;
  for (let start = 0; start + height <= side; start += 2) {
    let score = 0;
    for (let y = start + hidden; y < start + height; y++) score += detail[y];
    if (score > most * 1.001) {
      most = score;
      top = start;
    }
  }
  if (most <= 0) top = Math.floor((side - height) / 2);

  const crop = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width * 4; x++) {
      crop[y * width * 4 + x] = pixels[((top + y) * side + left) * 4 + x];
    }
  }
  return { values: coverDarkness(crop), width, height };
}

export interface SpineLines {
  /** 印在浅色书脊上的深线：越暗越粗 */
  dark: Uint8ClampedArray;
  /** 印在深色书脊上的浅线：越亮越粗 */
  light: Uint8ClampedArray;
}

/** 返回每个像素的墨量（0–255），深浅两份 */
export function engraveSpines(
  width: number,
  height: number,
  gap: number,
  picture: Darkness
): SpineLines {
  const dark = new Uint8ClampedArray(width * height);
  const light = new Uint8ClampedArray(width * height);
  const centreX = width / 2;
  const centreY = height * CENTRE;
  const { values, width: columns, height: rows } = picture;
  const sample = (x: number, y: number) => {
    const u = clamp((x / width) * columns - 0.5, 0, columns - 1);
    const v = clamp((y / height) * rows - 0.5, 0, rows - 1);
    const [u0, v0] = [Math.floor(u), Math.floor(v)];
    const [u1, v1] = [Math.min(columns - 1, u0 + 1), Math.min(rows - 1, v0 + 1)];
    const upper = values[v0 * columns + u0] * (1 - u + u0) + values[v0 * columns + u1] * (u - u0);
    const lower = values[v1 * columns + u0] * (1 - u + u0) + values[v1 * columns + u1] * (u - u0);
    const value = upper * (1 - v + v0) + lower * (v - v0);
    // 拉开一点层次，隔着几条书脊也认得出
    return value * value * (3 - 2 * value);
  };
  for (let py = 0; py < height; py++) {
    const y = py + 0.5 - centreY;
    for (let px = 0; px < width; px++) {
      const x = px + 0.5 - centreX;
      const r = Math.sqrt(x * x + y * y);
      const line = Math.round(r / gap) * gap;
      const away = Math.abs(r - line);
      // 取线心上的明暗，线的两边才平行
      const depth = sample((x * line) / r + centreX, (y * line) / r + centreY);
      const range = THICKEST - THINNEST;
      const ink = (share: number) =>
        clamp((gap * (THINNEST + range * share)) / 2 - away + 0.5, 0, 1) * 255;
      dark[py * width + px] = ink(depth);
      light[py * width + px] = ink(1 - depth);
    }
  }
  return { dark, light };
}
