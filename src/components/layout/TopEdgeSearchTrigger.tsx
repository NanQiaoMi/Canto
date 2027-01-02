"use client";

import { useEffect, useRef } from "react";
import { isScrubbing } from "@/lib/disc/scrub";
import { hasOpenPanel } from "@/lib/panels/panelExclusivity";
import { usePanelStore } from "@/store/panelStore";

/** 停留这么久才算有意；去点浏览器标签页时路过不算 */
const DWELL_MS = 350;

export function TopEdgeSearchTrigger() {
  // 任何面板（含搜索自身）打开时，边缘手势都不再触发，避免误叠一层搜索
  const isBlocked = usePanelStore((state) => hasOpenPanel(state.panels));
  const openPanel = usePanelStore((state) => state.openPanel);
  const touchStartYRef = useRef<number | null>(null);

  useEffect(() => {
    // 1. 鼠标停在最上沿
    let dwell: ReturnType<typeof setTimeout> | undefined;
    const cancelDwell = () => {
      clearTimeout(dwell);
      dwell = undefined;
    };
    const handleMouseMove = (e: MouseEvent) => {
      // 按着拖东西（拨唱片、拖歌）经过上沿也不算
      if (e.clientY > 15 || e.buttons !== 0 || isBlocked) cancelDwell();
      else dwell ??= setTimeout(() => openPanel("search"), DWELL_MS);
    };

    // 2. Touch pull-down detection from top edge
    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length > 0 && e.touches[0].clientY <= 40) {
        touchStartYRef.current = e.touches[0].clientY;
      } else {
        touchStartYRef.current = null;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (touchStartYRef.current !== null && e.touches.length > 0) {
        const deltaY = e.touches[0].clientY - touchStartYRef.current;
        if (deltaY > 30 && !isBlocked && !isScrubbing()) {
          openPanel("search");
          touchStartYRef.current = null;
        }
      }
    };

    const handleTouchEnd = () => {
      touchStartYRef.current = null;
    };

    document.documentElement.addEventListener("mouseleave", cancelDwell);
    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: true });
    window.addEventListener("touchend", handleTouchEnd, { passive: true });

    return () => {
      cancelDwell();
      document.documentElement.removeEventListener("mouseleave", cancelDwell);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleTouchEnd);
    };
  }, [openPanel, isBlocked]);

  return null;
}
