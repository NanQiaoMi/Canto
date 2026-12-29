import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { useCoverTravel } from "./useCoverTravel";

/** 从一排封面点进一张歌单，再原样回来：封面放大缩小，滚动位置和焦点都放回去 */
export function useOpenedPlaylist<T>() {
  const [opened, setOpened] = useState<T | null>(null);
  const travel = useCoverTravel();
  const pageRef = useRef<HTMLDivElement>(null);
  const backTo = useRef<{ top: number; button: HTMLElement | null }>({ top: 0, button: null });

  const open = useCallback(
    (button: HTMLElement, playlist: T) => {
      const top = pageRef.current?.closest("main")?.scrollTop ?? 0;
      backTo.current = { top, button };
      travel.open(button, () => setOpened(playlist));
    },
    [travel]
  );
  const close = useCallback(() => travel.close(() => setOpened(null)), [travel]);

  const wasOpen = useRef(false);
  useLayoutEffect(() => {
    const isOpen = opened !== null;
    if (wasOpen.current === isOpen) return;
    wasOpen.current = isOpen;
    const main = pageRef.current?.closest("main");
    if (main) main.scrollTop = isOpen ? 0 : backTo.current.top;
    if (!isOpen) backTo.current.button?.focus({ preventScroll: true });
  }, [opened]);

  return { opened, open, close, pageRef };
}
