import { useEffect } from "react";
import { playbackCommands } from "@/domain/playback/playbackCommands";
import { getPlaybackClockSnapshot } from "@/lib/playback/playbackClock";
import { pauseWhenAway, readPauseWhenAway } from "@/lib/playback/pauseWhenAway";

/** 离开页面就停，回来接着放。离开前本来就没在放的，回来也不放 */
export function usePauseWhenAway(): void {
  const isOn = pauseWhenAway.use();
  useEffect(readPauseWhenAway, []);
  useEffect(() => {
    if (!isOn) return;
    let isStoppedByUs = false;
    const handleVisibility = () => {
      const { isPlaying } = getPlaybackClockSnapshot();
      if (document.visibilityState === "hidden") {
        isStoppedByUs = isPlaying;
        if (isPlaying) playbackCommands.togglePlayback({ target: false });
      } else {
        if (isStoppedByUs && !isPlaying) playbackCommands.togglePlayback({ target: true });
        isStoppedByUs = false;
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [isOn]);
}
