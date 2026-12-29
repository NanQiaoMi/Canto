const HOLD_MS = 450;
const MOVE_PX = 8;

/**
 * 手机上长按一行歌等于点右键。安卓自己会发右键事件，苹果不会，所以统一在这里补一个。
 * 能拖动排序的列表里长按是拿起来（hooks/useRowDrag.ts），没挪动就放下时由它来补。
 */
export function listenForLongPress(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let start = { x: 0, y: 0 };
  let isOpened = false;

  const drop = () => clearTimeout(timer);
  const handleStart = (event: TouchEvent) => {
    drop();
    isOpened = false;
    const touch = event.touches[0];
    const target = event.target;
    if (event.touches.length !== 1 || !touch || !(target instanceof Element)) return;
    if (!target.closest("[data-song-menu]") || target.closest("[data-reorder]")) return;
    start = { x: touch.clientX, y: touch.clientY };
    timer = setTimeout(() => {
      isOpened = true;
      sendMenuEvent(target, start.x, start.y);
    }, HOLD_MS);
  };
  const handleMove = (event: TouchEvent) => {
    const touch = event.touches[0];
    if (!touch || Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > MOVE_PX) drop();
  };
  const handleEnd = (event: TouchEvent) => {
    drop();
    // 手指抬起时别再补一次点击，不然刚打开就点中了菜单或那首歌
    if (isOpened && event.cancelable) event.preventDefault();
    isOpened = false;
  };

  document.addEventListener("touchstart", handleStart, { passive: true });
  document.addEventListener("touchmove", handleMove, { passive: true });
  document.addEventListener("touchend", handleEnd, { passive: false });
  document.addEventListener("touchcancel", drop);
  document.addEventListener("contextmenu", drop, true);
  return () => {
    drop();
    document.removeEventListener("touchstart", handleStart);
    document.removeEventListener("touchmove", handleMove);
    document.removeEventListener("touchend", handleEnd);
    document.removeEventListener("touchcancel", drop);
    document.removeEventListener("contextmenu", drop, true);
  };
}

export function sendMenuEvent(target: EventTarget, clientX: number, clientY: number): void {
  target.dispatchEvent(
    new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX, clientY })
  );
}
