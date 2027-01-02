import type { LyricAlignment, LyricFontFamily } from "@/store/lyricSettingsStore";

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** 设置里的默认值 */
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

/**
 * 歌词设置里的颜色。白色是旧深色界面的默认值，印在纸上看不见，
 * 所以当作“没有指定”，跟随页面的墨色；其余颜色照用户选的来。
 */
export function customLyricColor(color: string | undefined): string | undefined {
  if (!color) return undefined;
  const value = color.replace(/\s/g, "").toLowerCase();
  return /^#fff(fff)?$|^white$|^rgba?\(255,255,255[,)]/.test(value) ? undefined : color;
}

/**
 * 自选颜色印出来的样子：掺进墨色，亮黄、荧光绿印在白天的纸上也看得清。
 * 底色本身就是颜色的地方（全屏歌词、预览）用 --lyric-keep 掺得更多。
 */
export function printedLyricColor(color: string | undefined): string | undefined {
  const own = customLyricColor(color);
  return own && `color-mix(in oklab, ${own} var(--lyric-keep, 45%), rgb(var(--c-ink)))`;
}

/** 全屏歌词当前句的字号：跟着窗口走（手机约 34px，大屏约 96px），再乘上用户选的大小。 */
export function computeFullscreenLyricSize(
  width: number,
  height: number,
  fontSize: number
): number {
  const base = clamp(Math.min(width * 0.055, height * 0.1), 34, 96);
  return Math.round(base * (fontSize / BASE_FONT_SIZE));
}
