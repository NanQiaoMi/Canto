import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { cancelRaf, requestRaf } from "@/lib/perf/rafScheduler";
import { sendMenuEvent } from "@/lib/songMenu/longPress";

export interface RowDrag {
  from: number;
  to: number;
}

interface RowDragOptions {
  /** 包着 VirtualList 的那一层；每行一样高 */
  boxRef: RefObject<HTMLElement | null>;
  /** 跟着手走的那一行，盖在列表上 */
  liftedRef: RefObject<HTMLElement | null>;
  rowHeight: number;
  /** 每行一个稳定的名字；拖到一半列表自己变了就放弃这次拖动 */
  keys: string[];
  isEnabled: boolean;
  onMove: (from: number, to: number) => void;
}

/** 鼠标走这么远才算拖，不到就还是点击 */
const DRAG_PX = 8;
/** 手指按住这么久才拿起来，不到就还是滚动 */
const HOLD_MS = 350;
/** 靠近上下边这么近，列表自己往前滚 */
const EDGE_PX = 56;
const EDGE_SPEED = 0.6;
const SETTLE_MS = 180;

const clamp = (value: number, max: number) => Math.max(0, Math.min(max, value));

const isStill = () => Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);

/** 列表里拖动排序：鼠标按住拖，手指长按再拖，键盘 Alt+上下。放下时才真正改顺序。 */
export function useRowDrag({
  boxRef,
  liftedRef,
  rowHeight,
  keys,
  isEnabled,
  onMove,
}: RowDragOptions): RowDrag | null {
  const [drag, setDrag] = useState<RowDrag | null>(null);
  const latest = useRef({ count: keys.length, onMove });
  const cancelRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    latest.current = { count: keys.length, onMove };
  });

  const move = useCallback((from: number, to: number) => {
    // 顺序和位移要在同一帧里换，分两次画会闪一下
    flushSync(() => {
      setDrag(null);
      if (from !== to) latest.current.onMove(from, to);
    });
  }, []);

  const order = keys.join("\n");
  useEffect(() => cancelRef.current(), [order]);

  useEffect(() => {
    const box = boxRef.current;
    if (!box || !isEnabled) return;
    let press: { x: number; y: number; from: number; grab: number } | null = null;
    let active: RowDrag | null = null;
    let isSettling = false;
    let hasMoved = false;
    let pointerY = 0;
    let frame = 0;
    let lastTick = 0;
    let holdTimer: ReturnType<typeof setTimeout> | undefined;
    let settleTimer: ReturnType<typeof setTimeout> | undefined;
    let stopTouch: (() => void) | undefined;

    const list = () => box.querySelector<HTMLElement>("[data-virtual-list]");
    const indexAt = (y: number) => {
      const scroller = list();
      if (!scroller) return -1;
      const top = y - scroller.getBoundingClientRect().top + scroller.scrollTop;
      const index = Math.floor(top / rowHeight);
      return index >= 0 && index < latest.current.count ? index : -1;
    };
    const lift = (top: number) => {
      if (liftedRef.current) liftedRef.current.style.transform = `translateY(${top}px)`;
    };

    const place = () => {
      const scroller = list();
      if (!active || !press || !scroller) return;
      const y = pointerY - scroller.getBoundingClientRect().top - press.grab;
      const top = clamp(y, Math.max(0, scroller.clientHeight - rowHeight));
      lift(top);
      const to = clamp(
        Math.round((scroller.scrollTop + top) / rowHeight),
        latest.current.count - 1
      );
      if (to === active.to) return;
      active = { ...active, to };
      setDrag(active);
    };

    const tick = (now: number) => {
      const scroller = list();
      if (!active || !scroller) return;
      const elapsed = lastTick ? Math.min(50, now - lastTick) : 0;
      lastTick = now;
      const { top, bottom } = scroller.getBoundingClientRect();
      const way = pointerY < top + EDGE_PX ? -1 : pointerY > bottom - EDGE_PX ? 1 : 0;
      if (way) {
        scroller.scrollTop += way * elapsed * EDGE_SPEED;
        place();
      }
      frame = requestRaf(tick);
    };

    const pressAt = (target: EventTarget | null, x: number, y: number) => {
      if (isSettling || !(target instanceof Element) || !target.closest("[data-list-row]")) return;
      // 行里的「移除」这些词照常点
      const button = target.closest("button");
      if (button && !button.matches("[data-row-main]")) return;
      const from = indexAt(y);
      const scroller = list();
      if (from < 0 || !scroller) return;
      const rowTop = scroller.getBoundingClientRect().top + from * rowHeight - scroller.scrollTop;
      press = { x, y, from, grab: y - rowTop };
      pointerY = y;
    };

    const begin = () => {
      if (!press) return;
      active = { from: press.from, to: press.from };
      hasMoved = false;
      setDrag(active);
      place();
      lastTick = 0;
      frame = requestRaf(tick);
    };

    const drop = () => {
      clearTimeout(holdTimer);
      cancelRaf(frame);
      stopTouch?.();
      stopTouch = undefined;
      press = null;
      active = null;
    };

    const finish = (isKept: boolean) => {
      const done = active;
      drop();
      const scroller = list();
      if (!done) return;
      const to = isKept ? done.to : done.from;
      const lifted = liftedRef.current;
      if (!scroller || !lifted || isStill()) return move(done.from, to);
      isSettling = true;
      setDrag({ from: done.from, to });
      lifted.style.transition = `transform ${SETTLE_MS}ms ease-out`;
      lift(to * rowHeight - scroller.scrollTop);
      settleTimer = setTimeout(() => {
        isSettling = false;
        lifted.style.transition = "";
        move(done.from, to);
      }, SETTLE_MS);
    };

    /** 列表变了或面板关了：不滑回去，直接放手 */
    const abandon = () => {
      if (!active && !isSettling) return drop();
      drop();
      clearTimeout(settleTimer);
      isSettling = false;
      if (liftedRef.current) liftedRef.current.style.transition = "";
      setDrag(null);
    };
    cancelRef.current = abandon;

    const handlePointerDown = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      pressAt(event.target, event.clientX, event.clientY);
    };
    const handlePointerMove = (event: PointerEvent) => {
      if (!press || event.pointerType !== "mouse") return;
      if (event.buttons === 0) return finish(false);
      pointerY = event.clientY;
      if (active) return place();
      if (Math.abs(event.clientY - press.y) > DRAG_PX) begin();
    };
    const handlePointerUp = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      if (!active) return drop();
      // 松手后浏览器还会补一次点击，不能当成点歌
      const swallow = (click: MouseEvent) => {
        click.stopPropagation();
        click.preventDefault();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, true), 0);
      finish(true);
    };

    const handleTouchStart = (event: TouchEvent) => {
      if (active) return finish(false);
      drop();
      const touch = event.touches[0];
      const target = event.target;
      if (event.touches.length !== 1 || !touch || !target) return;
      pressAt(target, touch.clientX, touch.clientY);
      if (!press) return;
      const handleMove = (move: TouchEvent) => {
        const point = move.touches[0];
        if (!press || !point) return;
        pointerY = point.clientY;
        if (active) {
          // 拿起来之后既不滚动列表，也不把整张纸划走
          move.preventDefault();
          move.stopPropagation();
          if (Math.hypot(point.clientX - press.x, point.clientY - press.y) > DRAG_PX) {
            hasMoved = true;
          }
          place();
        } else if (Math.hypot(point.clientX - press.x, point.clientY - press.y) > DRAG_PX) {
          drop();
        }
      };
      const handleEnd = (end: TouchEvent) => {
        if (!active) return drop();
        end.preventDefault();
        const at = press;
        finish(end.type === "touchend");
        // 拿起来又原地放下：是想看这首歌的菜单
        if (at && !hasMoved && end.type === "touchend") sendMenuEvent(target, at.x, at.y);
      };
      // 挂在手指按着的元素上：滚远了它会被列表收走，但触摸事件仍然只发给它
      target.addEventListener("touchmove", handleMove as EventListener, { passive: false });
      target.addEventListener("touchend", handleEnd as EventListener);
      target.addEventListener("touchcancel", handleEnd as EventListener);
      stopTouch = () => {
        target.removeEventListener("touchmove", handleMove as EventListener);
        target.removeEventListener("touchend", handleEnd as EventListener);
        target.removeEventListener("touchcancel", handleEnd as EventListener);
      };
      holdTimer = setTimeout(begin, HOLD_MS);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const way = { ArrowUp: -1, ArrowDown: 1 }[event.key];
      const row = event.target instanceof Element && event.target.closest("[data-list-row]");
      if (!way || !row) return;
      event.preventDefault();
      event.stopPropagation();
      if (active || isSettling) return;
      const from = indexAt(row.getBoundingClientRect().top + rowHeight / 2);
      const to = from + way;
      if (from < 0 || to < 0 || to >= latest.current.count) return;
      move(from, to);
      const moved = [...box.querySelectorAll("[data-list-row]")].find(
        (item) => indexAt(item.getBoundingClientRect().top + rowHeight / 2) === to
      );
      moved?.querySelector<HTMLElement>("[data-row-main]")?.focus({ preventScroll: true });
      moved?.scrollIntoView?.({ block: "nearest" });
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !active) return;
      // 只放弃这次拖动，不关面板
      event.preventDefault();
      event.stopPropagation();
      finish(false);
    };
    const handleMenu = (event: Event) => {
      if (active) event.preventDefault();
    };
    const handleNativeDrag = (event: Event) => event.preventDefault();

    box.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    box.addEventListener("touchstart", handleTouchStart, { passive: true });
    box.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keydown", handleEscape, true);
    box.addEventListener("contextmenu", handleMenu);
    box.addEventListener("dragstart", handleNativeDrag);
    return () => {
      abandon();
      cancelRef.current = () => undefined;
      box.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      box.removeEventListener("touchstart", handleTouchStart);
      box.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keydown", handleEscape, true);
      box.removeEventListener("contextmenu", handleMenu);
      box.removeEventListener("dragstart", handleNativeDrag);
    };
  }, [boxRef, liftedRef, rowHeight, isEnabled, move]);

  return drag;
}
