"use client";

import { useMemo, useSyncExternalStore } from "react";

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
