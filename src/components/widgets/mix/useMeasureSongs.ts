import { useCallback, useEffect, useRef, useState } from "react";
import { usePanelBusy } from "@/components/shared/panelLifecycle";
import { resolveAudioSourceBlob } from "@/lib/audio/audioSource";
import { useCrossfadeStore } from "@/store/crossfadeStore";
import type { Song } from "@/types/song";

/** 逐首量节奏，边量边报。关掉页面就停在当前这首 */
export function useMeasureSongs() {
  const analyze = useCrossfadeStore((state) => state.analyzeSongBPM);
  const [progress, setProgress] = useState<string | null>(null);
  const isStopped = useRef(false);
  usePanelBusy(progress !== null);
  useEffect(() => {
    isStopped.current = false;
    return () => {
      isStopped.current = true;
    };
  }, []);

  const measure = useCallback(
    async (songs: Song[]): Promise<{ done: number; failed: number }> => {
      let done = 0;
      let failed = 0;
      isStopped.current = false;
      for (const song of songs) {
        if (isStopped.current) break;
        setProgress(`正在量《${song.title}》，第 ${done + failed + 1} 首，共 ${songs.length} 首`);
        try {
          const { blob } = await resolveAudioSourceBlob(song);
          await analyze(song.id, blob);
          done += 1;
        } catch (error) {
          failed += 1;
          console.warn("[智能混音] 没量成:", error);
        }
      }
      setProgress(null);
      return { done, failed };
    },
    [analyze]
  );
  const stop = useCallback(() => {
    isStopped.current = true;
  }, []);
  return { measure, stop, progress };
}
