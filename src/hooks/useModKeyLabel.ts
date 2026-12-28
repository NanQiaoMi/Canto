"use client";

import { useSyncExternalStore } from "react";

const isApplePlatform = () => /mac|iphone|ipad|ipod/i.test(navigator.platform || "");
const noopSubscribe = () => () => undefined;

/** 按系统给出组合键写法：苹果设备 ⌘L，其他系统 Ctrl+L */
export function useModKeyLabel(key: string): string {
  const isApple = useSyncExternalStore(noopSubscribe, isApplePlatform, () => false);
  return isApple ? `⌘${key}` : `Ctrl+${key}`;
}
