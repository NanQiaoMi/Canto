"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const IDLE_MS = 3000;

/**
 * 几秒没有操作就隐藏控件，动一下鼠标、点一下屏幕或按键再出现。
 * paused 为 true 时一直显示；鼠标停在 [data-keep-visible] 上时也不隐藏。
 */
export function useIdleHide(paused: boolean): boolean {
  const [idle, setIdle] = useState(false);
  const usingMouse = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const arm = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(function hide() {
      if (usingMouse.current && document.querySelector("[data-keep-visible]:hover")) {
        timer.current = setTimeout(hide, IDLE_MS);
      } else setIdle(true);
    }, IDLE_MS);
  }, []);

  useEffect(() => {
    if (paused) return;
    const wake = (event: Event) => {
      if ("pointerType" in event) usingMouse.current = event.pointerType === "mouse";
      setIdle(false);
      arm();
    };
    const events = ["pointermove", "pointerdown", "keydown"] as const;
    // 冒泡阶段：点击处理先看到「刚才是隐藏的」
    events.forEach((name) => window.addEventListener(name, wake));
    arm();
    return () => {
      events.forEach((name) => window.removeEventListener(name, wake));
      if (timer.current) clearTimeout(timer.current);
      setIdle(false);
    };
  }, [arm, paused]);

  return !paused && idle;
}
