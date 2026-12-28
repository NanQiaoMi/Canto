"use client";

import React, { useEffect, useMemo } from "react";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { SideSheet, Word, sheetStyles } from "@/components/paper/SideSheet";
import { EMOTION_LOCAL_ESTIMATE_NOTICE } from "@/lib/emotion/localEmotionEstimator";
import { useAIStore } from "@/store/aiStore";
import { useCrossfadeStore } from "@/store/crossfadeStore";
import { setEmotionCallbacks, useEmotionStore } from "@/store/emotionStore";
import { usePanelStore } from "@/store/panelStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import EmotionVisualizer from "./EmotionVisualizer";

interface EmotionMatrixViewProps {
  isOpen: boolean;
  onClose: () => void;
}

const EmotionMatrixView: React.FC<EmotionMatrixViewProps> = ({ isOpen, onClose }) => {
  const songs = usePlaylistStore(selectSongs);
  const points = useEmotionStore((state) => state.points);
  const viewMode = useEmotionStore((state) => state.viewMode);
  const setViewMode = useEmotionStore((state) => state.setViewMode);
  const searchQuery = useEmotionStore((state) => state.searchQuery);
  const setSearchQuery = useEmotionStore((state) => state.setSearchQuery);
  const initializePoints = useEmotionStore((state) => state.initializePoints);
  const autoTagBatch = useEmotionStore((state) => state.autoTagBatch);
  const stopTagging = useEmotionStore((state) => state.stopTagging);
  const taggingStatus = useEmotionStore((state) => state.taggingStatus);

  const aiEnabled = useAIStore((state) => state.isEnabled);
  const aiConfigs = useAIStore((state) => state.configs);
  const activeConfigId = useAIStore((state) => state.activeConfigId);
  const bpmDatabase = useCrossfadeStore((state) => state.bpmDatabase);
  const openPanel = usePanelStore((state) => state.openPanel);

  const activeAIConfig = useMemo(() => {
    const selected = aiConfigs.find((c) => c.id === activeConfigId) ?? aiConfigs[0] ?? null;
    return selected && selected.apiKey?.trim() ? selected : null;
  }, [aiConfigs, activeConfigId]);

  const hasAIConfig = Boolean(aiEnabled && activeAIConfig);

  const bpmBySongId = useMemo(
    () => new Map(bpmDatabase.map((info) => [info.songId, info])),
    [bpmDatabase]
  );

  useEffect(() => {
    if (!isOpen) return;
    setEmotionCallbacks({
      getSongs: () => songs,
      getAIConfig: () => ({
        isEnabled: aiEnabled,
        config: activeAIConfig
          ? {
              id: activeAIConfig.id,
              apiKey: activeAIConfig.apiKey,
              baseUrl: activeAIConfig.baseUrl,
              model: activeAIConfig.model,
            }
          : null,
      }),
      getBPMInfo: (songId) => bpmBySongId.get(songId),
    });
    initializePoints(songs);
  }, [isOpen, songs, aiEnabled, activeAIConfig, bpmBySongId, initializePoints]);

  const provenanceSummary = useMemo(() => {
    if (songs.length === 0) {
      return "曲库里还没有歌";
    }
    const aiCount = points.filter((p) => p.source === "ai").length;
    if (!hasAIConfig) {
      return EMOTION_LOCAL_ESTIMATE_NOTICE;
    }
    if (aiCount === 0) {
      return "位置是按节拍、调式和歌词估的，还没问过 AI";
    }
    if (aiCount < points.length) {
      return `AI 看过 ${aiCount} 首，其余 ${points.length - aiCount} 首是估的`;
    }
    return `${aiCount} 首都由 AI 看过`;
  }, [songs.length, points, hasAIConfig]);

  const handleAnalyze = () => {
    if (songs.length === 0) return;
    void autoTagBatch(songs.map((s) => s.id));
  };

  return (
    <SideSheet
      full
      isOpen={isOpen}
      onClose={onClose}
      title="情感矩阵"
      actions={
        taggingStatus ? (
          <Word onClick={stopTagging}>
            停下（{taggingStatus.current}/{taggingStatus.total}）
          </Word>
        ) : hasAIConfig ? (
          <Word disabled={songs.length === 0} onClick={handleAnalyze}>
            让 AI 看一遍
          </Word>
        ) : (
          <>
            <Word disabled={songs.length === 0} onClick={handleAnalyze}>
              重新估一遍
            </Word>
            <Word onClick={() => openPanel("aiSettings")}>设置 AI</Word>
          </>
        )
      }
    >
      <div className={sheetStyles.sub}>
        <span data-testid="emotion-status-notice">{provenanceSummary}</span>
        <TextTabs
          label="怎么看"
          value={viewMode}
          options={[
            ["matrix", "一首一个点"],
            ["heatmap", "看疏密"],
          ]}
          onChange={setViewMode}
        />
      </div>
      <input
        type="search"
        value={searchQuery}
        onChange={(event) => setSearchQuery(event.target.value)}
        placeholder="找歌名或歌手，找到的会标出来"
        aria-label="找歌名或歌手"
        className={`${sheetStyles.field} mt-3 shrink-0`}
      />
      <div className="relative my-4 min-h-0 flex-1">
        {songs.length === 0 ? (
          <p className="py-6 text-soft">导入歌曲后，会按节拍、调式和歌词给每首歌找一个位置。</p>
        ) : (
          <EmotionVisualizer />
        )}
      </div>
      <p className="shrink-0 pb-5 text-soft">{points.length} 首歌，点一个点就播放。</p>
    </SideSheet>
  );
};

export default EmotionMatrixView;
