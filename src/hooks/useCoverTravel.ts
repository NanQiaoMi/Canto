import { useCallback, useRef } from "react";
import { canAnimate, changeScreen, whenScreenSettled } from "@/lib/theme/screenChange";

const NAME = "canto-playlist-cover";

/** 点歌单时，它的封面放大成歌单页的大封面；返回时缩回原来那一格 */
export function useCoverTravel() {
  const originRef = useRef<HTMLElement | null>(null);

  const open = useCallback((card: Element, show: () => void) => {
    const origin = card.querySelector<HTMLElement>("[data-playlist-cover]");
    originRef.current = origin;
    if (!origin || !canAnimate()) {
      show();
      return;
    }
    // 只给点中的这一格起名：同一个名字一页只能有一个
    origin.style.viewTransitionName = NAME;
    changeScreen("cover", () => {
      origin.style.viewTransitionName = "";
      show();
    });
  }, []);

  const close = useCallback((hide: () => void) => {
    const origin = originRef.current;
    originRef.current = null;
    if (!origin?.isConnected || !canAnimate()) {
      hide();
      return;
    }
    changeScreen("cover", () => {
      hide();
      origin.style.viewTransitionName = NAME;
    });
    void whenScreenSettled().then(() => (origin.style.viewTransitionName = ""));
  }, []);

  return { open, close };
}
