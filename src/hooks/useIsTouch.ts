"use client";

import { useMediaQuery } from "./useMediaQuery";

/** 主要用手指操作的设备：没有拖文件这回事，多半也没有键盘 */
export const useIsTouch = (): boolean => useMediaQuery("(pointer: coarse)");
