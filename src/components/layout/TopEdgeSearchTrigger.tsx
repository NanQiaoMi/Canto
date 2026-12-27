"use client";

import { useEffect, useRef } from "react";
import { hasOpenPanel } from "@/lib/panels/panelExclusivity";
import { usePanelStore } from "@/store/panelStore";

export function TopEdgeSearchTrigger() {
  // 任何面板（含搜索自身）打开时，边缘手势都不再触发，避免误叠一层搜索
  const isBlocked = usePanelStore((state) => hasOpenPanel(state.panels));
  const openPanel = usePanelStore((state) => state.openPanel);
  const touchStartYRef = useRef<number | null>(null);

  useEffect(() => {
    // 1. Mouse top-edge proximity detection
    const handleMouseMove = (e: MouseEvent) => {
      // If mouse is within top 15px and no panel is open
      if (e.clientY <= 15 && !isBlocked) {
        openPanel("search");
      }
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
        if (deltaY > 30 && !isBlocked) {
          openPanel("search");
          touchStartYRef.current = null;
        }
      }
    };

    const handleTouchEnd = () => {
      touchStartYRef.current = null;
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: true });
    window.addEventListener("touchend", handleTouchEnd, { passive: true });

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleTouchEnd);
    };
  }, [openPanel, isBlocked]);

  return (
    // Invisible top edge sensor bar
    <div
      data-testid="top-edge-search-sensor"
      onMouseEnter={() => {
        if (!isBlocked) {
          openPanel("search");
        }
      }}
      onPointerEnter={() => {
        if (!isBlocked) {
          openPanel("search");
        }
      }}
      className="fixed top-0 left-0 right-0 h-2.5 z-40 pointer-events-auto cursor-default select-none"
      aria-hidden="true"
    />
  );
}
