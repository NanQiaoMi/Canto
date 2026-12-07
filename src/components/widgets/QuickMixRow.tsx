"use client";

import React, { useCallback } from "react";
import { Shuffle } from "lucide-react";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import { useAudioStore } from "@/store/audioStore";
import { useListeningHistory } from "@/hooks/useListeningHistory";
import { toast } from "@/components/shared/GlassToast";
import { buildInstantMix } from "@/lib/mix/instantMix";

export const QUICK_MIX_COUNTS = [5, 10, 20] as const;

/**
 * 智能混音面板里的「快速来一组」（PR-4 并入原「灵感瞬间」）：不选种子曲，
 * 按新鲜度、播放次数和歌手多样性加权随机抽 N 首，直接替换当前队列播放。
 */
export function QuickMixRow({ onPlayed }: { onPlayed?: () => void }) {
  const songs = usePlaylistStore(selectSongs);
  const playQueue = useAudioStore((state) => state.playQueue);
  const { getPlayCount, getLastPlayedAt } = useListeningHistory();

  const handleGenerate = useCallback(
    (count: number) => {
      if (songs.length === 0) {
        toast.error("请先导入音乐");
        return;
      }
      const picked = buildInstantMix(songs, count, { getPlayCount, getLastPlayedAt });
      if (picked.length === 0) {
        toast.error("没有可播放的歌曲");
        return;
      }
      playQueue(picked, 0);
      toast.success(`已随机播放 ${picked.length} 首`);
      onPlayed?.();
    },
    [songs, getPlayCount, getLastPlayedAt, playQueue, onPlayed]
  );

  return (
    <section
      aria-label="快速来一组"
      className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur-xl"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Shuffle className="h-4 w-4 shrink-0 text-white/60" />
        <div className="min-w-0">
          <h4 className="text-sm font-medium text-white">快速来一组</h4>
          <p className="text-xs text-white/45">
            不选种子曲，优先久未听和没听过的歌，同一歌手不扎堆。
          </p>
        </div>
      </div>
      <div className="flex gap-2">
        {QUICK_MIX_COUNTS.map((count) => (
          <button
            key={count}
            type="button"
            onClick={() => handleGenerate(count)}
            disabled={songs.length === 0}
            className="rounded-xl bg-white/10 px-3 py-1.5 text-sm text-white/80 transition-colors hover:bg-white/20 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            {count} 首
          </button>
        ))}
      </div>
    </section>
  );
}
