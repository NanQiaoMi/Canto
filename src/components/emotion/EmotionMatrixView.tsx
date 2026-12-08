"use client";

import React, { useEffect, useMemo } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Button, Surface } from "@/components/ui/base";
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
      return "曲库暂无歌曲，导入歌曲后将自动生成本地估算坐标";
    }
    const aiCount = points.filter((p) => p.source === "ai").length;
    if (!hasAIConfig) {
      return EMOTION_LOCAL_ESTIMATE_NOTICE;
    }
    if (aiCount === 0) {
      return "已使用本地估算 · 点击 AI 校准可进一步细化坐标";
    }
    if (aiCount < points.length) {
      return `已使用 AI 校准 ${aiCount} 首 · 其余 ${points.length - aiCount} 首为本地估算`;
    }
    return `已使用 AI 校准全部 ${aiCount} 首曲目`;
  }, [songs.length, points, hasAIConfig]);

  if (!isOpen) return null;

  const handleAnalyze = () => {
    if (songs.length === 0) return;
    void autoTagBatch(songs.map((s) => s.id));
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="情感矩阵"
    >
      <Surface
        level="float"
        className="flex h-[84vh] w-full max-w-5xl flex-col overflow-hidden text-fg"
      >
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <div className="min-w-0">
            <h2 className="text-title font-semibold text-fg">情感矩阵</h2>
            <p
              data-testid="emotion-status-notice"
              className="mt-0.5 text-caption text-fg-secondary"
            >
              {provenanceSummary}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                size={14}
                aria-hidden="true"
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-fg-tertiary"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="筛选曲目或歌手"
                aria-label="筛选曲目或歌手"
                className="h-8 w-44 rounded-control border border-line bg-surface-content pl-8 pr-2.5 text-body text-fg placeholder:text-fg-tertiary focus:outline-none focus:ring-2 focus:ring-emphasis/40"
              />
            </div>

            <div className="flex items-center rounded-control border border-line bg-surface-content p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("matrix")}
                className={`h-7 rounded-control px-2.5 text-caption font-medium transition-colors ${
                  viewMode === "matrix"
                    ? "bg-emphasis text-emphasis-contrast"
                    : "text-fg-secondary hover:text-fg"
                }`}
              >
                散点
              </button>
              <button
                type="button"
                onClick={() => setViewMode("heatmap")}
                className={`h-7 rounded-control px-2.5 text-caption font-medium transition-colors ${
                  viewMode === "heatmap"
                    ? "bg-emphasis text-emphasis-contrast"
                    : "text-fg-secondary hover:text-fg"
                }`}
              >
                热力图
              </button>
            </div>

            {taggingStatus ? (
              <Button variant="secondary" size="sm" onClick={stopTagging}>
                停止 ({taggingStatus.current}/{taggingStatus.total})
              </Button>
            ) : hasAIConfig ? (
              <Button
                variant="primary"
                size="sm"
                disabled={songs.length === 0}
                onClick={handleAnalyze}
              >
                AI 校准
              </Button>
            ) : (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={songs.length === 0}
                  onClick={handleAnalyze}
                >
                  更新本地估算
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<SlidersHorizontal size={14} />}
                  onClick={() => openPanel("aiSettings")}
                >
                  配置 AI
                </Button>
              </>
            )}

            <Button
              variant="ghost"
              size="sm"
              aria-label="关闭情感矩阵"
              icon={<X size={16} />}
              onClick={onClose}
            />
          </div>
        </header>

        <div className="relative flex-1 min-h-0 bg-surface-base">
          {songs.length === 0 ? (
            <div className="flex h-full items-center justify-center p-8">
              <Surface
                level="content"
                className="max-w-sm border border-line px-6 py-5 text-center"
              >
                <p className="text-subhead font-medium text-fg">暂无可展示的曲目坐标</p>
                <p className="mt-1.5 text-body text-fg-secondary">
                  导入本地音乐后，将根据节拍、调式与歌词信息自动计算本地情感坐标。
                </p>
              </Surface>
            </div>
          ) : (
            <EmotionVisualizer />
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-2.5 text-caption text-fg-tertiary">
          <span>曲目数 {points.length}</span>
          <div className="flex items-center gap-4">
            <span>右上 · 高能明亮</span>
            <span>左上 · 张力阴郁</span>
            <span>左下 · 平静低沉</span>
            <span>右下 · 舒缓明亮</span>
          </div>
        </footer>
      </Surface>
    </div>
  );
};

export default EmotionMatrixView;
