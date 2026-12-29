/** 一首歌第一次放上大唱片时，线从外圈向里刻出来；再遇到就直接显示 */

const DRAW_MS = 800;
/** 换歌的斜扫先盖过来一半，再开始刻 */
const AFTER_WIPE_MS = 260;
/** 播放页和全屏歌词会叠着放同一张，两张都算第一次 */
const SAME_MOMENT_MS = 400;

const metAt = new Map<string, number>();

/** 这首歌是不是刚刚换上来的新面孔。打开应用时的第一首不算，它是接着上次放的 */
export function isNewDisc(songId: string, now = performance.now()): boolean {
  const met = metAt.get(songId);
  if (met !== undefined) return now - met < SAME_MOMENT_MS;
  metAt.set(songId, metAt.size === 0 ? -Infinity : now);
  return metAt.size > 1;
}

export interface DrawIn {
  /** 唱片刻好了，开始露出来；isLate 表示斜扫已经过去，不用再让它 */
  start: (isLate?: boolean) => void;
  cancel: () => void;
}

/**
 * 空白的外形：从断口顺时针转一圈，半径收掉 22%。断口就是正在往前走的刻针。
 * 100×100 的 SVG 路径。用画好的形状，不用 clip-path：边转边裁偶尔会卡一帧。
 */
export const BLANK_PATH = `M${Array.from({ length: 73 }, (_, i) => {
  const angle = (i / 72) * Math.PI * 2;
  const r = 50 * (1 - (0.22 * i) / 72);
  return `${(50 + r * Math.sin(angle)).toFixed(2)} ${(50 - r * Math.cos(angle)).toFixed(2)}`;
}).join("L")}Z`;

/**
 * blank 是盖在刻纹上的一张空白，边缘是一圈螺旋；它边转边缩，线就像从外往里画出来。
 * 只动 transform，不重画唱片。
 */
export function drawIn(blank: Element): DrawIn | null {
  if (
    typeof blank.animate !== "function" ||
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  ) {
    return null;
  }
  const animation = blank.animate(
    [{ transform: "rotate(0turn) scale(1.3)" }, { transform: "rotate(3turn) scale(0)" }],
    {
      duration: DRAW_MS,
      delay: AFTER_WIPE_MS,
      easing: "cubic-bezier(0.45, 0, 0.55, 1)",
      fill: "backwards",
    }
  );
  animation.pause();
  let isStarted = false;
  return {
    start: (isLate = false) => {
      // 听完响度会重刻一次，那时不能再从头画
      if (isStarted) return;
      isStarted = true;
      if (isLate) animation.currentTime = AFTER_WIPE_MS;
      animation.play();
    },
    cancel: () => animation.cancel(),
  };
}
