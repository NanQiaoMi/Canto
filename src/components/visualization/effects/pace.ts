import type { VisualizationEffect } from "@/lib/visualization/effects";

/**
 * 有些动作是一步一步走的（粒子挪一格、数值靠近一点）。以前画一帧走一步，
 * 屏幕快慢不同、限了帧率，动作就跟着变快变慢。现在按时间算该走几步。
 *
 * 每秒的步数照改之前在 165 Hz 屏上量到的帧率定，看起来和原来一样快：
 * 当时画不满的几种单独写，其余都是跟着屏幕走满的。
 */
const FULL_PACE = 165;
const PACE: Partial<Record<VisualizationEffect, number>> = {
  cinematicOrientalInk: 60,
  spectrumRing: 60,
  prismPulse: 100,
  cyberMatrix: 125,
};

/** 隔了 dt 毫秒，这种画面该走几步（可以不是整数） */
export function stepsFor(effect: VisualizationEffect, dt: number): number {
  return (dt * (PACE[effect] ?? FULL_PACE)) / 1000;
}

/** 每步靠近目标 rate 这么多，走 steps 步一共靠近多少 */
export function ease(rate: number, steps: number): number {
  return steps === 1 ? rate : 1 - Math.pow(1 - rate, steps);
}

/** 数值朝目标靠近 steps 步 */
export function follow(value: number, target: number, rate: number, steps: number): number {
  return value + (target - value) * ease(rate, steps);
}
