import { useState } from "react";
import { usePlaybackProgress } from "@/components/paper/PaperProgress";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";
import { scrubTime } from "@/lib/disc/scrub";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";

/** 拉直的线和一圈一圈的线共用：放到哪了、线要不要匀速往前走、点一处跳过去 */
export function useGrooveTime(songId: string, duration: number) {
  const { currentTime } = usePlaybackProgress();
  const isPlaying = usePlaybackClock((state) => state.isPlaying);
  const scrub = scrubTime.use();
  const isLive = usePlayerStore((state) => state.currentSong?.id === songId);
  const seekTo = useAudioStore((state) => state.seekTo);
  // 声音已经换歌、画面还没换的那一瞬间，停在原来的地方
  const [heldTime, setHeldTime] = useState(isLive ? currentTime : 0);
  if (isLive && heldTime !== currentTime) setHeldTime(currentTime);
  return {
    time: Math.min(duration, scrub ?? heldTime),
    isMoving: isPlaying && scrub === null,
    seek: (time: number) => {
      if (isLive) seekTo(time);
    },
  };
}
