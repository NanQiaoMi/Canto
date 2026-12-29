"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { pickPlayable, type PickProgress } from "@/lib/recommendation/pickPlayable";
import { canPlay } from "@/services/playability";
import type { Song } from "@/types/song";

/** 从排好先后的歌里挑出能放的，边挑边报进度。离开页面或重新开始时，前一次自动停下。 */
export function usePlayablePick() {
  const [progress, setProgress] = useState<string | null>(null);
  const job = useRef<AbortController | null>(null);
  useEffect(() => () => job.current?.abort(), []);

  const pick = useCallback(
    async (
      prepare: (signal: AbortSignal) => Promise<Song[]>,
      count: number
    ): Promise<PickProgress<Song> | null> => {
      job.current?.abort();
      const controller = new AbortController();
      const { signal } = controller;
      job.current = controller;
      setProgress("正在找歌");
      try {
        const ordered = await prepare(signal);
        const result = await pickPlayable(ordered, count, {
          songOf: (song) => song,
          canPlay,
          signal,
          onProgress: ({ found, failed }) => {
            if (signal.aborted) return;
            const skipped = failed > 0 ? `，跳过放不了的 ${failed} 首` : "";
            setProgress(`试过能放的 ${found.length} 首，共要 ${count} 首${skipped}`);
          },
        });
        return signal.aborted ? null : result;
      } catch (error) {
        if (signal.aborted) return null;
        console.warn("[智能混音] 没挑出来:", error);
        return { found: [], failed: 0 };
      } finally {
        if (!signal.aborted) setProgress(null);
      }
    },
    []
  );

  return { pick, progress };
}
