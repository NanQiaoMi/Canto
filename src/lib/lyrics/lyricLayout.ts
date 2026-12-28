import type { LyricAlignment, LyricFontFamily } from "@/store/lyricSettingsStore";

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** 设置里的默认值；按它换算，默认设置下的观感不变 */
const BASE_FONT_SIZE = 16;
const BASE_LINE_HEIGHT = 1.5;
/** 非当前句相对当前句的大小 */
export const INACTIVE_LINE_SCALE = 0.64;

export function lyricFontClass(fontFamily: LyricFontFamily): string {
  if (fontFamily === "sans-serif") return "font-lyric-sans";
  if (fontFamily === "cursive") return "font-lyric-hand";
  return "font-serif";
}

export function lyricAlignClass(alignment: LyricAlignment): string {
  if (alignment === "left") return "items-start text-left";
  if (alignment === "right") return "items-end text-right";
  return "items-center text-center";
}

/** 行距设置同时管句内折行和句与句的间隔 */
export function lyricSpacing(lineHeight: number, gap: number): { lineHeight: number; gap: number } {
  const ratio = lineHeight / BASE_LINE_HEIGHT;
  return { lineHeight: Number((1.3 * ratio).toFixed(3)), gap: Math.round(gap * ratio) };
}

export interface FullscreenLyricLayout {
  /** 手机宽度：底栏分两行 */
  phone: boolean;
  /** 当前句字号；其余句子整体缩小，不改字号，免得切句时重新折行 */
  fontSize: number;
  /** 顶部按钮占用的高度 */
  top: number;
  /** 底栏占用的高度 */
  bottom: number;
}

/** 字号跟着窗口走（手机约 30px，大屏约 56px），再乘上用户在设置里选的大小。 */
export function computeFullscreenLyricLayout(
  width: number,
  height: number,
  fontSize: number
): FullscreenLyricLayout {
  const phone = width < 640;
  const short = height < 480;
  const base = clamp(Math.min(width * 0.029, height * 0.075), 30, 56);
  return {
    phone,
    fontSize: Math.round(base * (fontSize / BASE_FONT_SIZE)),
    top: short ? 56 : 80,
    bottom: phone ? 168 : 120,
  };
}
