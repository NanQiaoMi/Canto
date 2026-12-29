import { useEffect, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { cancelRaf, requestRaf } from "@/lib/perf/rafScheduler";
import { sendMenuEvent } from "@/lib/songMenu/longPress";

/** 和 hooks/useRowDrag.ts 一样的手感；那个只认一样高、挨着的行，这里中间隔着翻面 */
const DRAG_PX = 8;
const HOLD_MS = 350;
const EDGE_PX = 56;
const EDGE_SPEED = 0.6;

export type Move = (from: number, to: number) => void;
type BoxRef = RefObject<HTMLDivElement | null>;
export interface Drag {
  from: number;
  to: number;
  /** 落点的线画在哪一行的哪一边 */
  row: number;
  edge: "top" | "bottom";
}

/** 行留在原位，只画一条落点线：两面之间的高度不会跟着手跳。order 变了就放弃这次拖动 */
export function useTapeDrag(
  boxRef: BoxRef,
  chipRef: BoxRef,
  order: string,
  canEdit: boolean,
  move: Move
) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const cancelRef = useRef<() => boolean>(() => false);
  const latest = useRef(move);
  useEffect(() => {
    latest.current = move;
  });

  useEffect(() => {
    const box = boxRef.current;
    if (!box || !canEdit) return;
    let press: { x: number; y: number; from: number; grab: number; target: Element } | null = null;
    let active: Drag | null = null;
    let pointerY = 0;
    let hasMoved = false;
    let frame = 0;
    let lastTick = 0;
    let holdTimer: ReturnType<typeof setTimeout> | undefined;

    const place = () => {
      if (!active || !press) return;
      const { top, height } = box.getBoundingClientRect();
      const lift = Math.max(0, Math.min(height - 46, pointerY - top - press.grab));
      if (chipRef.current) chipRef.current.style.transform = `translateY(${lift}px)`;
      let nearest = Infinity;
      const next = { ...active };
      for (const row of box.querySelectorAll<HTMLElement>("[data-index]")) {
        const rect = row.getBoundingClientRect();
        const offset = pointerY - rect.top - rect.height / 2;
        if (Math.abs(offset) >= nearest) continue;
        nearest = Math.abs(offset);
        next.row = Number(row.dataset.index);
        next.edge = offset > 0 ? "bottom" : "top";
      }
      const slot = next.row + (next.edge === "bottom" ? 1 : 0);
      next.to = slot > next.from ? slot - 1 : slot;
      if (next.row === active.row && next.edge === active.edge) return;
      active = next;
      setDrag(next);
    };
    const tick = (now: number) => {
      const scroller = box.closest("main");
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
    const drop = () => {
      const wasActive = active !== null;
      clearTimeout(holdTimer);
      cancelRaf(frame);
      press = null;
      active = null;
      if (wasActive) setDrag(null);
      return wasActive;
    };
    cancelRef.current = drop;
    const begin = () => {
      if (!press) return;
      const { from } = press;
      active = { from, to: from, row: from, edge: "top" };
      hasMoved = false;
      lastTick = 0;
      setDrag(active);
      place();
      frame = requestRaf(tick);
    };

    const handleDown = (event: PointerEvent) => {
      const { target, button, clientX: x, clientY: y } = event;
      const row = target instanceof Element && target.closest<HTMLElement>("[data-index]");
      // 第二根手指按下来也算放弃
      if (drop() || button !== 0 || !row) return;
      const grab = y - row.getBoundingClientRect().top;
      press = { x, y, from: Number(row.dataset.index), grab, target };
      pointerY = y;
      if (event.pointerType !== "mouse") holdTimer = setTimeout(begin, HOLD_MS);
    };
    const handleMove = (event: PointerEvent) => {
      if (!press) return;
      const isMouse = event.pointerType === "mouse";
      if (isMouse && event.buttons === 0) return void drop();
      pointerY = event.clientY;
      const isFar = Math.hypot(event.clientX - press.x, pointerY - press.y) > DRAG_PX;
      hasMoved ||= isFar;
      if (active) place();
      else if (isFar && isMouse) begin();
      else if (isFar) drop();
    };
    const handleUp = () => {
      const [done, at, wasMoved] = [active, press, hasMoved];
      if (!done || !at) return void drop();
      // 松手后浏览器还会补一次点击，不能当成点歌
      const swallow = (click: MouseEvent) => {
        click.stopPropagation();
        click.preventDefault();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, true), 50);
      // 落点线和新顺序同一帧里换
      flushSync(() => {
        drop();
        if (done.from !== done.to) latest.current(done.from, done.to);
      });
      // 拿起来又原地放下：是想看这首歌的菜单
      if (!wasMoved) sendMenuEvent(at.target, at.x, at.y);
    };
    /** 拿着歌时不滚动、不弹系统菜单 */
    const hold = (event: Event) => {
      if (active) event.preventDefault();
    };

    const page = new AbortController();
    const { signal } = page;
    box.addEventListener("pointerdown", handleDown, { signal });
    window.addEventListener("pointermove", handleMove, { signal });
    window.addEventListener("pointerup", handleUp, { signal });
    window.addEventListener("pointercancel", drop, { signal });
    window.addEventListener("blur", drop, { signal });
    box.addEventListener("touchmove", hold, { passive: false, signal });
    box.addEventListener("contextmenu", hold, { signal });
    return () => {
      drop();
      page.abort();
    };
  }, [boxRef, chipRef, order, canEdit]);

  return { drag, cancelRef };
}
