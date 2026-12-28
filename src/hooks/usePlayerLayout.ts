"use client";

import { useMemo } from "react";
import { useViewportSize } from "@/hooks/useHomeStageLayout";

const ACTIONS_HEIGHT = 44;
const PAGE_BOTTOM = 20;
/** 封面太小就没有意义，直接不显示（如手机横屏） */
const MIN_COVER = 96;
/** 单列时给歌词留的最小高度，约两三行 */
const MIN_LYRICS = 110;

export interface PlayerLayout {
  /** 左封面右歌词；窄窗口改为上下单列 */
  twoColumns: boolean;
  /** 手机宽度：收起音量条、缩小按键间距 */
  phone: boolean;
  /** 矮窗口：曲目信息只留歌名和歌手 */
  compactInfo: boolean;
  /** 0 表示不显示封面 */
  coverSize: number;
  paddingTop: number;
  paddingBottom: number;
  /** 播放条占用的高度，报错提示据此停在它上方 */
  dockHeight: number;
}

/**
 * 播放页排布：封面、曲目信息、操作按钮、（歌词）、播放条依次占位。
 * 封面大小由剩余高度推出，不写死，否则矮窗口里内容会压到播放条上。
 */
export function computePlayerLayout(width: number, height: number): PlayerLayout {
  const twoColumns = width >= 1024 || (width >= 640 && height < 560);
  const phone = width < 640;
  const compactInfo = height < 700;
  const paddingTop = twoColumns ? 32 : compactInfo ? 16 : 56;
  const dockHeight = phone ? 136 : 156;
  const infoHeight = compactInfo ? 62 : 124;
  const gaps = twoColumns ? 60 : 72;

  const free = height - paddingTop - infoHeight - ACTIONS_HEIGHT - gaps - dockHeight - PAGE_BOTTOM;
  const size = twoColumns
    ? Math.min(free, width * 0.36, Math.min(500, Math.max(460, width * 0.26)))
    : Math.min(free - MIN_LYRICS, width * 0.7, 420);

  return {
    twoColumns,
    phone,
    compactInfo,
    coverSize: size < MIN_COVER ? 0 : Math.floor(size),
    paddingTop,
    paddingBottom: PAGE_BOTTOM,
    dockHeight,
  };
}

export function usePlayerLayout(): PlayerLayout {
  const { width, height } = useViewportSize();
  return useMemo(() => computePlayerLayout(width, height), [width, height]);
}
