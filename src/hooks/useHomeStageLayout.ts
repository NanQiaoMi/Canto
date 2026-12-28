"use client";

import { useMemo, useSyncExternalStore } from "react";

/** 封套的设计尺寸：唱片、邻卡间距等都按它的比例缩放 */
export const BASE_SLEEVE_SIZE = 324;

/** 大窗口里封套随宽度放大（1920 宽约 +20%），到这个尺寸为止 */
const MAX_SLEEVE_SIZE = 460;

/** 底部播放条加留白；手机上播放条下面还有主导航 */
const BAR_RESERVE = 100;
const PHONE_BAR_RESERVE = 146;
/** 封面下方到歌手名底部的高度（间距 36 + 歌名 28 + 歌手 26 + 余量 8） */
const CAPTION_HEIGHT = 98;
/** 封面流一行的高度 = 封套 × 1.12（居中卡片会放大到 1.08） */
export const STAGE_ROW_RATIO = 1.12;

const clamp = (min: number, value: number, max: number) => Math.min(max, Math.max(min, value));

export interface HomeStageLayout {
  /** 太矮的窗口（如手机横屏）放不下时钟，直接不显示 */
  showClock: boolean;
  clockTop: number;
  clockFontSize: number;
  stageTop: number;
  stageBottom: number;
  sleeveSize: number;
}

/**
 * 主界面竖向排布：时钟 → 封面 → 歌名 → 播放条，依次占位，互不重叠。
 * 尺寸由窗口宽高推出，而不是写死，否则矮窗口里封面会盖住日期。
 */
export function computeHomeStageLayout(width: number, height: number): HomeStageLayout {
  const showClock = height >= 520;
  const stageBottom = width < 760 ? PHONE_BAR_RESERVE : BAR_RESERVE;
  const clockTop = Math.round(clamp(width < 760 ? 64 : 80, height * 0.09, 104));
  const clockFontSize = Math.round(clamp(44, height * 0.0845, 76));
  // 时钟行高 1.5 倍字号，日期行约 24
  const clockHeight = Math.round(clockFontSize * 1.5) + 24;
  const stageTop = showClock ? clockTop + clockHeight + 16 : 64;

  const fitHeight = (height - stageTop - stageBottom - CAPTION_HEIGHT) / STAGE_ROW_RATIO;
  // 手机上给两侧邻卡和露出的唱片留位置
  const fitWidth = width * 0.66;
  const preferred = clamp(BASE_SLEEVE_SIZE, width * 0.2025, MAX_SLEEVE_SIZE);
  const sleeveSize = Math.floor(Math.max(96, Math.min(fitHeight, fitWidth, preferred)));

  return {
    showClock,
    clockTop,
    clockFontSize,
    stageTop,
    stageBottom,
    sleeveSize,
  };
}

const subscribe = (onChange: () => void) => {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
};
// 快照用字符串，尺寸不变时引用稳定
const getSnapshot = () => `${window.innerWidth}x${window.innerHeight}`;
const getServerSnapshot = () => "1400x900";

export function useViewportSize(): { width: number; height: number } {
  const viewport = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return useMemo(() => {
    const [width, height] = viewport.split("x").map(Number);
    return { width, height };
  }, [viewport]);
}

export function useHomeStageLayout(): HomeStageLayout {
  const { width, height } = useViewportSize();
  return useMemo(() => computeHomeStageLayout(width, height), [width, height]);
}
