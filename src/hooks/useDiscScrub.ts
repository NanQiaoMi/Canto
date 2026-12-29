import { useEffect, type RefObject } from "react";
import { playbackCommands } from "@/domain/playback/playbackCommands";
import { isOnEdge, scrubTime, turnsBetween } from "@/lib/disc/scrub";
import { TURN_SECONDS, holdTurntable } from "@/lib/disc/turntable";
import { getPlaybackClockSnapshot } from "@/lib/playback/playbackClock";

const DRAG_PX = 8;

interface Grab {
  pointerId: number;
  x: number;
  y: number;
  /** 真的转起来之后才有 */
  turning: { angle: number; from: number; to: number; duration: number; hand: Hand } | null;
}
type Hand = ReturnType<typeof holdTurntable>;

/**
 * 抓着大唱片的边缘转：唱片转一圈是 26 秒，手拨一圈也走 26 秒的歌。
 * 松手才跳过去，和拖进度条一样。没拨动 8 像素就只是一次普通的点击。
 */
export function useDiscScrub(discRef: RefObject<HTMLElement | null>, isEnabled: boolean): void {
  useEffect(() => {
    const disc = discRef.current;
    if (!disc || !isEnabled) return;
    let grab: Grab | null = null;

    const fromCentre = (event: PointerEvent) => {
      const box = disc.getBoundingClientRect();
      const x = event.clientX - box.left - box.width / 2;
      const y = event.clientY - box.top - box.height / 2;
      return { angle: Math.atan2(y, x), isEdge: isOnEdge(x, y, box.width / 2) };
    };
    const mark = (state: "near" | "held" | null) => {
      if (state) disc.dataset.edge = state;
      else delete disc.dataset.edge;
    };
    const letGo = (isKept: boolean) => {
      const turning = grab?.turning;
      grab = null;
      mark(null);
      if (!turning) return;
      if (isKept) playbackCommands.seekTo(turning.to);
      else turning.hand.turnBy(0);
      turning.hand.release();
      scrubTime.set(null);
    };

    const handleDown = (event: PointerEvent) => {
      if (grab || event.button !== 0 || !fromCentre(event).isEdge) return;
      grab = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, turning: null };
    };
    const handleHover = (event: PointerEvent) => {
      if (grab || event.pointerType !== "mouse" || event.buttons !== 0) return;
      const { duration } = getPlaybackClockSnapshot();
      mark(duration > 0 && fromCentre(event).isEdge ? "near" : null);
    };
    const handleLeave = () => {
      if (!grab?.turning) mark(null);
    };
    const handleMove = (event: PointerEvent) => {
      if (event.pointerId !== grab?.pointerId) return;
      if (event.pointerType === "mouse" && event.buttons === 0) return letGo(false);
      const { angle } = fromCentre(event);
      const turning = grab.turning;
      if (!turning) {
        if (Math.hypot(event.clientX - grab.x, event.clientY - grab.y) <= DRAG_PX) return;
        const { currentTime, duration } = getPlaybackClockSnapshot();
        if (duration <= 0) return letGo(false);
        const hand = holdTurntable();
        grab.turning = { angle, from: currentTime, to: currentTime, duration, hand };
        mark("held");
        scrubTime.set(currentTime);
        return;
      }
      const moved = turnsBetween(turning.angle, angle) * TURN_SECONDS;
      turning.angle = angle;
      // 到头就转不动了
      turning.to = Math.max(0, Math.min(turning.duration, turning.to + moved));
      turning.hand.turnBy(turning.to - turning.from);
      scrubTime.set(turning.to);
    };
    const handleUp = (event: PointerEvent) => {
      if (event.pointerId !== grab?.pointerId) return;
      if (grab.turning) {
        // 松手后浏览器还会补一次点击，不能当成「打开播放页」
        const swallow = (click: MouseEvent) => {
          click.stopPropagation();
          click.preventDefault();
        };
        window.addEventListener("click", swallow, { capture: true, once: true });
        setTimeout(() => window.removeEventListener("click", swallow, true), 0);
      }
      letGo(true);
    };
    const handleCancel = (event: PointerEvent) => {
      if (event.pointerId === grab?.pointerId) letGo(false);
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !grab?.turning) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      letGo(false);
    };
    const handleNativeDrag = (event: Event) => event.preventDefault();

    disc.addEventListener("pointerdown", handleDown);
    disc.addEventListener("pointermove", handleHover);
    disc.addEventListener("pointerleave", handleLeave);
    disc.addEventListener("dragstart", handleNativeDrag);
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleCancel);
    window.addEventListener("keydown", handleEscape, true);
    return () => {
      // 换歌或离开这一页：放手，不跳
      letGo(false);
      disc.removeEventListener("pointerdown", handleDown);
      disc.removeEventListener("pointermove", handleHover);
      disc.removeEventListener("pointerleave", handleLeave);
      disc.removeEventListener("dragstart", handleNativeDrag);
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleCancel);
      window.removeEventListener("keydown", handleEscape, true);
    };
  }, [discRef, isEnabled]);
}
