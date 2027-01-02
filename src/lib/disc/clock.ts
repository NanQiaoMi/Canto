/** 唱片钟的算法：指针角度、念出来的时间、防烧屏的挪动 */

export interface ClockAngles {
  hour: number;
  minute: number;
  second: number;
}

/** 从正上方起顺时针的度数。时针和分针跟着秒走，不会到整分才跳一下 */
export function clockAngles(date: Date): ClockAngles {
  const second = date.getSeconds();
  const minute = date.getMinutes() + second / 60;
  const hour = (date.getHours() % 12) + minute / 60;
  return { hour: hour * 30, minute: minute * 6, second: second * 6 };
}

/** 接着上次的角度往前转到 target，过整分时不会倒着转一整圈 */
export function turnForward(previous: number, target: number): number {
  return previous + ((((target - previous) % 360) + 360) % 360);
}

/** 离下一次跳秒还有多少毫秒 */
export const untilNextSecond = (now: number): number => 1000 - (now % 1000);

const partOfDay = (hour: number): string => {
  if (hour < 6) return "凌晨";
  if (hour < 12) return "上午";
  if (hour < 13) return "中午";
  if (hour < 18) return "下午";
  return "晚上";
};

/** 念出来的时间：下午 3 点 42 分 */
export function spokenTime(date: Date): string {
  const hour = date.getHours();
  const minute = date.getMinutes();
  const shown = hour > 12 ? hour - 12 : hour;
  return `${partOfDay(hour)} ${shown} 点${minute === 0 ? "整" : ` ${minute} 分`}`;
}

/** 大字用的两位数 */
export const twoDigits = (value: number): string => String(value).padStart(2, "0");

const DRIFT_EVERY_MS = 3 * 60_000;
/** 离原位最远几像素；样式里四周的留白要比它大 */
export const DRIFT_PX = 6;
const DRIFT_STEPS: readonly (readonly [number, number])[] = [
  [0, 0],
  [3, -3],
  [6, 0],
  [3, 3],
  [0, 6],
  [-3, 3],
  [-6, 0],
  [-3, -3],
  [0, -6],
];

/** 每三分钟整个画面挪几像素，免得同一处一直亮着烧屏。只看时间，切走再回来也接得上 */
export function driftAt(now: number): readonly [number, number] {
  return DRIFT_STEPS[Math.floor(now / DRIFT_EVERY_MS) % DRIFT_STEPS.length];
}

/** 空唱片的一根线：半圈一段弧，从外圈绕到片心。100×100 的 SVG 路径 */
export function blankGroove(laps: number, outer = 49.6, inner = 9): string {
  const halves = laps * 2;
  const radiusAt = (i: number) => outer - ((outer - inner) * i) / halves;
  let path = `M50 ${(50 - outer).toFixed(2)}`;
  for (let i = 1; i <= halves; i++) {
    const arc = (radiusAt(i - 1) + radiusAt(i)) / 2;
    const y = i % 2 ? 50 + radiusAt(i) : 50 - radiusAt(i);
    path += `A${arc.toFixed(2)} ${arc.toFixed(2)} 0 0 1 50 ${y.toFixed(2)}`;
  }
  return path;
}
