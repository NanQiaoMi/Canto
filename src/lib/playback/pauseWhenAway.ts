import { createSignal } from "@/lib/state/signal";

const KEY = "canto_pause_when_away";

/** 切到别的标签页或最小化时要不要停下，默认不停 */
export const pauseWhenAway = createSignal(false);

export function readPauseWhenAway(): void {
  try {
    pauseWhenAway.set(localStorage.getItem(KEY) === "1");
  } catch {
    // 读不到就按默认的来
  }
}

/** 没记下来返回 false，这次打开里照样有效 */
export function setPauseWhenAway(isOn: boolean): boolean {
  pauseWhenAway.set(isOn);
  try {
    localStorage.setItem(KEY, isOn ? "1" : "0");
    return true;
  } catch {
    return false;
  }
}
