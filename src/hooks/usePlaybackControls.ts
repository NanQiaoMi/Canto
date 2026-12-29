import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import { useQueueStore } from "@/store/queueStore";
import { describePlaybackError } from "@/lib/audio/describePlaybackError";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";

/** 首页、播放条、全屏歌词共用的播放按钮逻辑，保证同一个按钮在哪里按都一样。 */
export function usePlaybackControls() {
  const currentSong = usePlayerStore((state) => state.currentSong);
  const loopMode = usePlayerStore((state) => state.loopMode);
  const playerIsLoading = usePlayerStore((state) => state.isLoading);
  const isPlaying = usePlaybackClock((state) => state.isPlaying);
  const clockIsLoading = usePlaybackClock((state) => state.isLoading);
  const error = useAudioStore((state) => state.error);
  const togglePlaybackIntent = useAudioStore((state) => state.togglePlaybackIntent);
  const playQueue = useAudioStore((state) => state.playQueue);
  const nextSong = useAudioStore((state) => state.nextSong);
  const prevSong = useAudioStore((state) => state.prevSong);
  const queue = useQueueStore((state) => state.queue);
  const queueIndex = useQueueStore((state) => state.currentIndex);
  const setQueueIndex = useQueueStore((state) => state.setCurrentIndex);

  const skip = (direction: "previous" | "next") => {
    if (queue.length === 0) return;
    const safeIndex = Math.max(0, Math.min(queueIndex, queue.length - 1));
    const activeIndex = currentSong
      ? queue[queueIndex]?.id === currentSong.id
        ? queueIndex
        : queue.findIndex((song) => song.id === currentSong.id)
      : -1;

    if (activeIndex >= 0 || loopMode === "shuffle") {
      const from = activeIndex >= 0 ? activeIndex : safeIndex;
      // 位置没变就不写，写一次要把整个列表存一遍
      if (from !== queueIndex) setQueueIndex(from);
      if (direction === "next") nextSong();
      else prevSong();
      return;
    }

    // 正在放的歌已被移出列表：currentIndex 指向的就是下一首的候选，上一首取它前面那首
    playQueue(
      queue,
      direction === "next" ? safeIndex : (safeIndex - 1 + queue.length) % queue.length
    );
  };

  const isQueued = Boolean(currentSong && queue.some((song) => song.id === currentSong.id));

  return {
    currentSong,
    queueLength: queue.length,
    isPlaying,
    isLoading: clockIsLoading || playerIsLoading,
    errorMessage: error ? describePlaybackError(error) : null,
    isSkipDisabled: isQueued ? queue.length <= 1 : queue.length === 0,
    toggle: togglePlaybackIntent,
    skip,
  };
}
