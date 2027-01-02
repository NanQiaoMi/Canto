import { playbackCommands } from "@/domain/playback/playbackCommands";
import { useABLoopStore } from "@/store/abLoopStore";
import { usePlayerStore } from "@/store/playerStore";
import { seekTo } from "./playbackActions";

/** 再短就听不成句了 */
export const SHORTEST_LOOP = 1;
/** 离歌的结尾留一点，免得先放完、跳到下一首 */
const TAIL = 0.1;
/** 离结尾这么近时改用定时器：浏览器大约 0.25 秒才报一次时间，光等它会多唱出半个字 */
const CLOSE = 0.6;

let timer: ReturnType<typeof setTimeout> | undefined;

/** 正在循环的那一段。换了歌就自动取消。 */
export function currentLoop(): { a: number; b: number } | null {
  const { isEnabled, pointA, pointB, songId, clearBothPoints } = useABLoopStore.getState();
  if (!isEnabled || pointA === null || pointB === null) return null;
  if (songId !== null && songId !== usePlayerStore.getState().currentSong?.id) {
    clearBothPoints();
    return null;
  }
  return { a: pointA, b: pointB };
}

/** 放过了这一段的结尾，就回到开头 */
export function keepInLoop(audio: HTMLAudioElement): void {
  clearTimeout(timer);
  const loop = currentLoop();
  if (!loop) return;
  const left = (loop.b - audio.currentTime) / (audio.playbackRate || 1);
  if (left <= 0) {
    audio.currentTime = loop.a;
    useABLoopStore.getState().incrementLoopCount();
  } else if (left < CLOSE && !audio.paused) {
    timer = setTimeout(() => !audio.paused && keepInLoop(audio), left * 1000 + 5);
  }
}

/** 两头谁先谁后都行；不短于一秒，也不超出这首歌 */
function fit(from: number, to: number): [number, number] {
  const { duration } = usePlayerStore.getState();
  const end = duration > 0 ? duration - TAIL : Infinity;
  const a = Math.max(0, Math.min(from, to, end - SHORTEST_LOOP));
  return [a, Math.min(end, Math.max(from, to, a + SHORTEST_LOOP))];
}

/** 从这一段的开头放起，放到结尾再回来 */
export function startLoop(songId: string, from: number, to: number): void {
  if (usePlayerStore.getState().currentSong?.id !== songId) return;
  const [a, b] = fit(from, to);
  seekTo(a);
  useABLoopStore.getState().startLoop(songId, a, b);
  playbackCommands.togglePlayback({ target: true });
}

/** 循环着的时候挪两头：正放着的地方还在里面就接着放，不打断 */
export function adjustLoop(from: number, to: number): void {
  const { songId, startLoop: restart } = useABLoopStore.getState();
  if (!currentLoop() || songId === null) return;
  const [a, b] = fit(from, to);
  const { currentTime } = usePlayerStore.getState();
  if (currentTime < a || currentTime >= b) seekTo(a);
  restart(songId, a, b);
}

export const stopLoop = (): void => useABLoopStore.getState().clearBothPoints();

/** 人自己点了一处：点在这一段后面，就是不想循环了 */
export function jumpTo(time: number): void {
  const loop = currentLoop();
  if (loop && time >= loop.b) stopLoop();
  seekTo(time);
}
