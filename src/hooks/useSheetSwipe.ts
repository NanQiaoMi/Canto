import { useEffect, useRef, type RefObject } from "react";
import { followFinger, isTakenByContent } from "@/lib/touch/followFinger";

/** 手机上的纸从下面升起来、往下划走；宽屏的从右边来、往右划走 */
export const isPhoneSheet = () =>
  typeof window !== "undefined" && Boolean(window.matchMedia?.("(max-width: 759px)")?.matches);

/** 甩得够快，不到一半也算 */
const FLING_SPEED = 0.5;
const FLING_MIN_PX = 32;

/** 手指划走一张纸：过半或甩出去就收起，否则弹回 */
export function useSheetSwipe(
  sheetRef: RefObject<HTMLElement | null>,
  isOpenRef: RefObject<boolean>,
  onClose: () => void
) {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    let isDown = false;
    let timer: ReturnType<typeof setTimeout>;
    const settle = () => {
      sheet.style.transition = "transform var(--touch) ease-out";
      sheet.style.transform = "";
    };
    const stop = followFinger(sheet, {
      way: (target) => {
        if (!isOpenRef.current) return null;
        isDown = isPhoneSheet();
        const way = isDown ? "down" : "right";
        return isTakenByContent(target, sheet, way) ? null : way;
      },
      onMove: (offset) => {
        clearTimeout(timer);
        sheet.style.transition = "none";
        sheet.style.transform = isDown ? `translateY(${offset}px)` : `translateX(${offset}px)`;
      },
      onEnd: (offset, speed) => {
        const size = isDown ? sheet.clientHeight : sheet.clientWidth;
        const isAway = offset > size / 2 || (speed > FLING_SPEED && offset > FLING_MIN_PX);
        if (!isAway) return settle();
        closeRef.current();
        // 外层接着往外走，这里停在松手的位置；要是没关成（比如只是退回上一级），就弹回来
        timer = setTimeout(() => {
          if (isOpenRef.current) settle();
        }, 60);
      },
    });
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [sheetRef, isOpenRef]);
}
