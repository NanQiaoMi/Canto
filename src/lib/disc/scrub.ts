import { createSignal } from "@/lib/state/signal";

/** 手拨着唱片时指着的那一刻（秒）；没在拨是 null。唱片上的印色和进度条都跟着它走 */
export const scrubTime = createSignal<number | null>(null);

export const isScrubbing = () => scrubTime.get() !== null;

/** 能抓的是外圈这一环；小唱片上放宽到手指按得住 */
const EDGE_FROM = 0.72;
const FINGER_PX = 44;

export function isOnEdge(x: number, y: number, radius: number): boolean {
  const distance = Math.hypot(x, y);
  const inner = Math.max(radius * 0.4, Math.min(radius * EDGE_FROM, radius - FINGER_PX));
  return distance >= inner && distance <= radius;
}

/** 从一个方向转到另一个方向走了多少圈，顺时针为正；总是走近的那边 */
export function turnsBetween(from: number, to: number): number {
  const turns = (to - from) / (2 * Math.PI);
  return turns - Math.round(turns);
}
