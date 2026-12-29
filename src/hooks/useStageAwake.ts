import { useEffect, useState, type RefObject } from "react";

const SLEEP_AFTER_MS = 3000;

/**
 * 可视化页的字和按钮：3 秒没人动就淡出，鼠标动、手指点、按键都会叫回来。
 * 鼠标正停在按钮上、或者用键盘走在按钮之间时不收。
 */
export function useStageAwake(isActive: boolean, controls: RefObject<HTMLElement | null>): boolean {
  const [isAwake, setAwake] = useState(true);

  useEffect(() => {
    if (!isActive) return;
    let timer: ReturnType<typeof setTimeout>;
    const isInUse = () =>
      Boolean(controls.current?.querySelector("button:hover, input:hover, :focus-visible"));
    const wait = () => {
      clearTimeout(timer);
      timer = setTimeout(() => (isInUse() ? wait() : setAwake(false)), SLEEP_AFTER_MS);
    };
    const wake = () => {
      setAwake(true);
      wait();
    };
    // 按钮淡出时浏览器会补发一次没有移动的 mousemove，不算人动的
    const handleMove = (event: PointerEvent) => {
      if (event.movementX === 0 && event.movementY === 0) return;
      wake();
    };
    wait();
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerdown", wake);
    window.addEventListener("wheel", wake, { passive: true });
    window.addEventListener("keydown", wake, true);
    window.addEventListener("focusin", wake);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("wheel", wake);
      window.removeEventListener("keydown", wake, true);
      window.removeEventListener("focusin", wake);
    };
  }, [isActive, controls]);

  return isAwake || !isActive;
}
