"use client";

import React, { useCallback } from "react";
import { sheetStyles } from "@/components/paper/SideSheet";
import { useAudioStore } from "@/store/audioStore";
import { useRecommendationStore } from "@/store/recommendationStore";
import { collectCandidates } from "@/store/actions/candidateActions";
import { useListeningHistory } from "@/hooks/useListeningHistory";
import { usePlayablePick } from "@/hooks/usePlayablePick";
import { toast } from "@/components/shared/GlassToast";
import { buildInstantMix } from "@/lib/mix/instantMix";

export const QUICK_MIX_COUNTS = [5, 10, 20] as const;
/** 多备这么多倍，放不了的才有得换 */
const SPARE = 5;

/**
 * 智能混音面板里的「随手来一组」：不选第一首，从曲库、歌单和公开榜单里
 * 按新鲜度、播放次数和歌手多样性随机抽，每首试过能放再开始。
 */
export function QuickMixRow({ onPlayed }: { onPlayed?: () => void }) {
  const playQueue = useAudioStore((state) => state.playQueue);
  const online = useRecommendationStore((state) => state.onlineSupplementEnabled);
  const { getPlayCount, getLastPlayedAt } = useListeningHistory();
  const { pick, progress } = usePlayablePick();

  const handleGenerate = useCallback(
    async (count: number) => {
      const result = await pick(async (signal) => {
        const { candidates } = await collectCandidates({ online, signal });
        const songs = candidates.map(({ song }) => song);
        return buildInstantMix(songs, count * SPARE, { getPlayCount, getLastPlayedAt });
      }, count);
      if (!result) return;
      if (result.found.length === 0) {
        toast.error(
          result.failed > 0
            ? `试了 ${result.failed} 首都放不了，登录账号或打开一个洛雪脚本再试`
            : "没找到歌，先导入歌曲，或者看看网络"
        );
        return;
      }
      playQueue(result.found, 0);
      toast.success(`正在放挑好的 ${result.found.length} 首`);
      onPlayed?.();
    },
    [pick, online, getPlayCount, getLastPlayedAt, playQueue, onPlayed]
  );

  return (
    <section
      aria-label="随手来一组"
      className="mt-10 flex shrink-0 flex-wrap items-end justify-between gap-x-10 gap-y-3 border-t border-line pt-5"
    >
      <div className={`${sheetStyles.text} !basis-56`}>
        <h3 className={`${sheetStyles.group} !mt-0`}>随手来一组</h3>
        <span role="status" className="text-soft">
          {progress ?? "先挑没听过和很久没听的，同一位歌手不会挤在一起。每首都先试过能放。"}
        </span>
      </div>
      <div className={sheetStyles.acts}>
        {QUICK_MIX_COUNTS.map((count) => (
          <button
            key={count}
            type="button"
            className={`${sheetStyles.word} text-title`}
            onClick={() => void handleGenerate(count)}
            disabled={progress !== null}
          >
            {count} 首
          </button>
        ))}
      </div>
    </section>
  );
}
