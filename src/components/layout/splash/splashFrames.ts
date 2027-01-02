interface WatchFramesOptions {
  /** 两帧间隔超过它就算卡住 */
  stallMs: number;
  /** 连续流畅这么久才算稳定 */
  calmMs: number;
  /** 最多等这么久；超过后直接当作稳定，慢机器也不会一直等 */
  limitMs: number;
  onStall?: () => void;
  onSettled?: () => void;
}

/**
 * 等画面真正流畅。浏览器在绘制大块新内容时可能好几百毫秒出不了一帧，开屏靠它避开这段时间。
 * 稳定或到达上限后自动停止，不是常驻循环；后台标签页不派发 rAF，会等用户切过来。
 *
 * @returns 取消函数
 */
export function watchFrames({
  stallMs,
  calmMs,
  limitMs,
  onStall,
  onSettled,
}: WatchFramesOptions): () => void {
  const startedAt = performance.now();
  let lastAt = startedAt;
  let calmSince = startedAt;
  let frame = 0;

  const request = () => {
    frame = window.requestAnimationFrame(tick);
  };
  const tick = () => {
    const now = performance.now();
    if (now - lastAt > stallMs) {
      calmSince = now;
      onStall?.();
    }
    lastAt = now;
    if (now - calmSince >= calmMs || now - startedAt >= limitMs) {
      onSettled?.();
      return;
    }
    request();
  };

  request();
  return () => window.cancelAnimationFrame(frame);
}
