/** 往哪个方向划才接手；sideways 是左右都行 */
export type SwipeWay = "right" | "down" | "sideways";

interface FollowFingerOptions {
  /** 手指落下时问一次；返回 null 就不管这一下 */
  way: (target: Element) => SwipeWay | null;
  /** 从接手那一刻起走了多远（像素，往左是负数） */
  onMove: (offset: number) => void;
  /** 松手。speed 是最后一小段的速度，像素每毫秒；被打断时两个都是 0 */
  onEnd: (offset: number, speed: number) => void;
}

/** 走这么远才看得出是横着划还是竖着划 */
const DECIDE_PX = 8;
/** 只看最后这段时间的速度，中途停过就不算甩 */
const SPEED_WINDOW_MS = 100;

/**
 * 让一块东西跟着手指走。只认单指触摸；方向不对就整个放手，滚动和点击照旧。
 * 用 touch 事件而不是 pointer：要在页面自己滚动起来之前拦下它。
 */
export function followFinger(element: HTMLElement, options: FollowFingerOptions): () => void {
  let way: SwipeWay | null = null;
  let start = { x: 0, y: 0 };
  /** 接手时手指已经走过的距离，扣掉它才不会跳一下 */
  let taken: number | null = null;
  let trail: { at: number; offset: number }[] = [];

  const release = (offset: number, speed: number) => {
    const wasFollowing = taken !== null;
    way = null;
    taken = null;
    trail = [];
    if (wasFollowing) options.onEnd(offset, speed);
  };

  const handleStart = (event: TouchEvent) => {
    release(0, 0);
    const touch = event.touches[0];
    if (event.touches.length !== 1 || !touch || !(event.target instanceof Element)) return;
    way = options.way(event.target);
    start = { x: touch.clientX, y: touch.clientY };
  };

  const handleMove = (event: TouchEvent) => {
    const touch = event.touches[0];
    if (!way || !touch) return;
    if (event.touches.length !== 1) return release(0, 0);
    const x = touch.clientX - start.x;
    const y = touch.clientY - start.y;
    const along = way === "down" ? y : x;
    if (taken === null) {
      if (Math.hypot(x, y) < DECIDE_PX) return;
      const isAcross = Math.abs(along) <= Math.abs(way === "down" ? x : y);
      if (isAcross || (way !== "sideways" && along < 0) || !event.cancelable) {
        way = null;
        return;
      }
      taken = along;
    }
    event.preventDefault();
    const moved = along - taken;
    const offset = way === "sideways" ? moved : Math.max(0, moved);
    trail = trail.filter((point) => event.timeStamp - point.at < SPEED_WINDOW_MS);
    trail.push({ at: event.timeStamp, offset });
    options.onMove(offset);
  };

  const handleEnd = (event: TouchEvent) => {
    const recent = trail.filter((point) => event.timeStamp - point.at < SPEED_WINDOW_MS);
    const first = recent[0];
    const last = trail.at(-1);
    const speed =
      first && last && last.at > first.at ? (last.offset - first.offset) / (last.at - first.at) : 0;
    release(last?.offset ?? 0, speed);
  };

  const handleCancel = () => release(0, 0);

  element.addEventListener("touchstart", handleStart, { passive: true });
  element.addEventListener("touchmove", handleMove, { passive: false });
  element.addEventListener("touchend", handleEnd);
  element.addEventListener("touchcancel", handleCancel);
  return () => {
    element.removeEventListener("touchstart", handleStart);
    element.removeEventListener("touchmove", handleMove);
    element.removeEventListener("touchend", handleEnd);
    element.removeEventListener("touchcancel", handleCancel);
  };
}

/**
 * 手指落下的地方自己要用这个方向：滑块、可拖的曲线、能翻页的册子、还没滚到头的列表。
 * 往上一直查到 root 为止。
 */
export function isTakenByContent(target: Element, root: Element, way: "right" | "down"): boolean {
  for (let node: Element | null = target; node; node = node.parentElement) {
    if (node.matches('input[type="range"], [contenteditable="true"]')) return true;
    if (way === "right" && node.matches("[data-turns-sideways]")) return true;
    if (getComputedStyle(node).touchAction === "none") return true;
    if ((way === "down" ? node.scrollTop : node.scrollLeft) > 0) return true;
    if (node === root) return false;
  }
  return false;
}
