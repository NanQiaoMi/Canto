"use client";

import React, { useCallback } from "react";
import { sheetStyles } from "@/components/paper/SideSheet";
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
        toast.error("先导入歌曲");
        return;
      }
      const picked = buildInstantMix(songs, count, { getPlayCount, getLastPlayedAt });
      if (picked.length === 0) {
        toast.error("没有可播放的歌曲");
        return;
      }
      playQueue(picked, 0);
      toast.success(`正在放挑好的 ${picked.length} 首`);
      onPlayed?.();
    },
    [songs, getPlayCount, getLastPlayedAt, playQueue, onPlayed]
  );

  return (
    <section aria-label="随手来一组" className={`${sheetStyles.now} flex-wrap`}>
      <div className={`${sheetStyles.text} !basis-56`}>
        <b className={sheetStyles.big}>随手来一组</b>
        <span>先挑没听过和很久没听的，同一位歌手不会挤在一起。</span>
      </div>
      <div className={sheetStyles.acts}>
        {QUICK_MIX_COUNTS.map((count) => (
          <button
            key={count}
            type="button"
            className={`${sheetStyles.word} text-title`}
            onClick={() => handleGenerate(count)}
            disabled={songs.length === 0}
          >
            {count} 首
          </button>
        ))}
      </div>
    </section>
  );
}
