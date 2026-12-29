import { useCallback, useEffect, useRef, useState } from "react";
import { playbackCommands } from "@/domain/playback/playbackCommands";
import { getPlaybackClockSnapshot } from "@/lib/playback/playbackClock";
import { usePlayerStore } from "@/store/playerStore";

interface Preview {
  key: string;
  audio: HTMLAudioElement;
  url: string;
}

/**
 * 工具里的试听：和播放器分开的一个小播放头，一次只放一段。
 * 开始时让正在放的歌停下，播放器一放歌它就让开。`active` 为假（面板关了）时停。
 */
export function usePreviewPlayer(active: boolean) {
  const current = useRef<Preview | null>(null);
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const isMainPlaying = usePlayerStore((state) => state.isPlaying);
  const volume = usePlayerStore((state) => (state.isMuted ? 0 : state.volume));

  const stop = useCallback(() => {
    const preview = current.current;
    if (!preview) return;
    current.current = null;
    preview.audio.pause();
    preview.audio.removeAttribute("src");
    URL.revokeObjectURL(preview.url);
    setPlayingKey(null);
  }, []);

  /** 放不出来返回 false（浏览器不认识这种格式） */
  const play = useCallback(
    async (key: string, blob: Blob, start = 0, length?: number): Promise<boolean> => {
      stop();
      const audio = new Audio();
      const url = URL.createObjectURL(blob);
      const preview = { key, audio, url };
      current.current = preview;
      audio.volume = Math.max(0, Math.min(1, volume));
      audio.ontimeupdate = () => {
        if (current.current !== preview) return;
        if (length && audio.currentTime >= start + length) stop();
        else setSeconds(audio.currentTime - start);
      };
      audio.onended = () => current.current === preview && stop();
      audio.src = url;
      audio.currentTime = start;
      setSeconds(0);
      setPlayingKey(key);
      if (getPlaybackClockSnapshot().isPlaying) {
        playbackCommands.togglePlayback({ target: false });
      }
      try {
        await audio.play();
        return true;
      } catch {
        // 被下一次试听换掉的不算失败
        if (current.current !== preview) return true;
        stop();
        return false;
      }
    },
    [stop, volume]
  );

  useEffect(() => {
    if (isMainPlaying) stop();
  }, [isMainPlaying, stop]);

  useEffect(() => {
    if (current.current) current.current.audio.volume = Math.max(0, Math.min(1, volume));
  }, [volume]);

  useEffect(() => {
    if (!active) stop();
    return stop;
  }, [active, stop]);

  return { playingKey, seconds, play, stop };
}
