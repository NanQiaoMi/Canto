/** 转一圈的时间。慢到看得清封面，又看得出在转 */
const TURN_MS = 26_000;
export const TURN_SECONDS = TURN_MS / 1000;
/** 从静止到匀速、从匀速到停下 */
const START_MS = 1200;
const STOP_MS = 1800;

/**
 * 全站只有一台转盘：首页、播放页、全屏歌词上的大唱片都从这里取角度，
 * 换页时接着转，不会跳回原位。匀速时由浏览器合成器转，不占主线程。
 */
const discs = new Set<Animation>();
let loadedId: string | null = null;
/** 停在一圈里的哪儿（毫秒） */
let position = 0;
let rate = 0;
let target = 0;
let stopRamp = () => {};
/** 有手按着：先不转，等松开 */
let isHeld = false;

const apply = (disc: Animation, rate: number) => {
  if (rate === 0) {
    disc.pause();
    return;
  }
  disc.playbackRate = rate;
  if (disc.playState !== "running") disc.play();
};

export function setTurning(isTurning: boolean): void {
  const next = isTurning ? 1 : 0;
  if (next === target) return;
  target = next;
  if (!isHeld) ramp();
}

/** 从一个转速慢慢变到另一个。返回停下不变的函数 */
function easeRate(from: number, to: number, onRate: (rate: number) => void): () => void {
  const length = Math.abs(to - from) * (to > from ? START_MS : STOP_MS);
  const startedAt = performance.now();
  let frame = 0;
  const step = (now: number) => {
    const done = length === 0 ? 1 : Math.min(1, Math.max(0, now - startedAt) / length);
    onRate(done === 1 ? to : from + (to - from) * done);
    if (done < 1) frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
}

function ramp(): void {
  stopRamp();
  stopRamp = easeRate(rate, target, (next) => {
    rate = next;
    discs.forEach((disc) => apply(disc, rate));
  });
}

const readPosition = (disc: Animation) => Number(disc.currentTime ?? 0) % TURN_MS;

/** 用手按住转盘。turnBy 是从按住的地方起转过了多少秒，负数是倒着转 */
export function holdTurntable(): { turnBy: (seconds: number) => void; release: () => void } {
  const [first] = discs;
  const start = first ? readPosition(first) : position;
  isHeld = true;
  stopRamp();
  rate = 0;
  discs.forEach((disc) => apply(disc, rate));
  return {
    turnBy: (seconds) => {
      position = (((start + seconds * 1000) % TURN_MS) + TURN_MS) % TURN_MS;
      discs.forEach((disc) => (disc.currentTime = position));
    },
    release: () => {
      isHeld = false;
      ramp();
    },
  };
}

/** 把一张大唱片放上转盘；换了歌就从正面朝上开始。返回拿下来的函数。 */
export function putOnTurntable(el: HTMLElement, songId: string): () => void {
  if (
    typeof el.animate !== "function" ||
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  ) {
    return () => undefined;
  }
  const other = discs.values().next().value;
  if (loadedId !== songId) position = 0;
  else if (other) position = readPosition(other);
  loadedId = songId;

  const disc = el.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], {
    duration: TURN_MS,
    iterations: Infinity,
  });
  disc.currentTime = position;
  apply(disc, rate);
  discs.add(disc);
  return () => {
    if (loadedId === songId) position = readPosition(disc);
    discs.delete(disc);
    disc.cancel();
  };
}

/**
 * 单独一张会慢慢转起来、慢慢停下的唱片（唱片架的展台），不跟着全站的转盘。
 * 不支持动画或要求减少动态时是 null。
 */
export function spinAlone(el: HTMLElement): {
  turn: (isTurning: boolean) => void;
  remove: () => void;
} | null {
  if (
    typeof el.animate !== "function" ||
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  ) {
    return null;
  }
  const disc = el.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], {
    duration: TURN_MS,
    iterations: Infinity,
  });
  disc.pause();
  let speed = 0;
  let stop = () => {};
  return {
    turn: (isTurning) => {
      stop();
      stop = easeRate(speed, isTurning ? 1 : 0, (next) => {
        speed = next;
        apply(disc, speed);
      });
    },
    remove: () => {
      stop();
      disc.cancel();
    },
  };
}
