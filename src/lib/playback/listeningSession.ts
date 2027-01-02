/**
 * 一次播放的计时：由当前机位的 timeupdate 推动，不依赖任何面板或 React 渲染。
 *
 * - 实际听满 minSeconds 才算一次播放，之后同一次播放只累加时长，不再重复计数。
 * - 每一步取「真实经过的时间」和「进度走过的时间」中较小的一个，
 *   所以暂停、缓冲、快进、休眠都不会虚增时长。
 * - 单曲循环走原生 loop 时没有 ended 事件，靠「从结尾跳回开头」识别新的一遍。
 */
export interface ListeningTick<T> {
  songId: string;
  song: T;
  position: number;
  duration: number;
  playbackRate: number;
  now: number;
}

export interface ListeningPlay<T> {
  song: T;
  startedAt: number;
}

export interface ListeningSessionOptions<T> {
  minSeconds: number;
  /** 计数之后，每攒够这么多秒写一次，避免每 250ms 写盘。 */
  flushSeconds: number;
  onPlay: (play: ListeningPlay<T>, seconds: number) => void;
  onListen: (play: ListeningPlay<T>, seconds: number) => void;
}

/** 距结尾 / 开头多少秒以内算「放完回到开头」。 */
const LOOP_EDGE_SECONDS = 2;

export function createListeningSession<T>(options: ListeningSessionOptions<T>) {
  let play: (ListeningPlay<T> & { songId: string }) | null = null;
  let counted = false;
  /** 还没写出去的秒数。 */
  let pending = 0;
  let last: { position: number; now: number } | null = null;

  const flush = (): void => {
    if (!play || !counted) return;
    const seconds = Math.floor(pending);
    if (seconds < 1) return;
    pending -= seconds;
    options.onListen(play, seconds);
  };

  /** 这次播放结束（切歌、放完）；下一次 tick 开始新的一次。 */
  const finish = (): void => {
    flush();
    play = null;
    counted = false;
    pending = 0;
    last = null;
  };

  /** 暂停或卡住：先把已听的写掉，恢复后从新位置接着算。 */
  const suspend = (): void => {
    flush();
    last = null;
  };

  const tick = (input: ListeningTick<T>): void => {
    const { songId, song, position, duration, playbackRate, now } = input;
    const looped =
      last !== null &&
      duration > LOOP_EDGE_SECONDS * 2 &&
      last.position > duration - LOOP_EDGE_SECONDS &&
      position < LOOP_EDGE_SECONDS;
    if (play && (play.songId !== songId || looped)) finish();
    if (!play) play = { songId, song, startedAt: now };

    if (last) {
      const elapsed = (now - last.now) / 1000;
      const advanced = (position - last.position) / (playbackRate > 0 ? playbackRate : 1);
      pending += Math.max(0, Math.min(elapsed, advanced));
    }
    last = { position, now };

    if (!counted) {
      if (pending < options.minSeconds) return;
      const seconds = Math.floor(pending);
      counted = true;
      pending -= seconds;
      options.onPlay(play, seconds);
    } else if (pending >= options.flushSeconds) {
      flush();
    }
  };

  return { tick, suspend, flush, finish };
}
