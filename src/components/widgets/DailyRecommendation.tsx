"use client";

import React, { useMemo, useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import {
  FolderPlus,
  Heart,
  HelpCircle,
  ListPlus,
  Music,
  Play,
  Pause,
  Plus,
  RefreshCw,
  Search,
  ThumbsDown,
  X,
  Disc3,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Button, Surface } from "@/components/ui/base";
import { buildRecommendationReasonDisplay } from "@/lib/recommendation/reasonDisplay";
import { getRecommendationSourceLabel } from "@/lib/recommendation/onlineSupplement";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";
import { useQueueStore } from "@/store/queueStore";
import { useRecommendationStore } from "@/store/recommendationStore";
import { useStatsAchievementsStore } from "@/store/statsAchievementsStore";
import { useFavoritesStore } from "@/store/favoritesStore";
import { useUIStore } from "@/store/uiStore";
import type { Song } from "@/types/song";
import {
  generateExplainableRecommendations,
  AVAILABLE_RECOMMENDATION_MODES,
  type DailyRecommendationMode,
} from "@/utils/recommendationLogic";
import { useDailyRecommendation } from "@/hooks/useDailyRecommendation";

interface DailyRecommendationProps {
  isOpen: boolean;
  onClose: () => void;
}

function formatDuration(seconds: number): string {
  if (!seconds || isNaN(seconds) || seconds <= 0) return "0:00";
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = String(Math.floor(seconds % 60)).padStart(2, "0");
  return `${minutes}:${remainingSeconds}`;
}

export const DailyRecommendation: React.FC<DailyRecommendationProps> = ({ isOpen, onClose }) => {
  const {
    recommendation,
    isLoading,
    refreshRecommendation,
    switchMode,
    hasRecommendation,
    recommendationGroups,
    recommendationMode,
    onlineReasons = {},
  } = useDailyRecommendation();

  const addToQueue = useQueueStore((state) => state.addToQueue);
  const insertNext = useQueueStore((state) => state.insertNext);
  const history = useQueueStore((state) => state.history);
  const playQueue = useAudioStore((state) => state.playQueue);
  const currentSong = usePlayerStore((state) => state.currentSong);
  const isPlaying = usePlaybackClock((state) => state.isPlaying);
  const togglePlaybackIntent = useAudioStore((state) => state.togglePlaybackIntent);
  const showToast = useUIStore((state) => state.showToast);
  // memo：handlePlaySong 与快捷键 effect 都依赖它，每轮新建会让监听反复重绑
  const togglePlay = useCallback(() => togglePlaybackIntent(), [togglePlaybackIntent]);
  const listeningStats = useStatsAchievementsStore((state) => state.listeningStats);
  const addNegativeFeedback = useRecommendationStore((state) => state.addNegativeFeedback);
  const clearNegativeFeedback = useRecommendationStore((state) => state.clearNegativeFeedback);
  const playHistory = useRecommendationStore((state) => state.playHistory);
  const storedRecommendations = useRecommendationStore((state) => state.recommendations);
  const onlineSupplementEnabled = useRecommendationStore(
    (state) => state.onlineSupplementEnabled ?? true
  );
  const setOnlineSupplementEnabled = useRecommendationStore(
    (state) => state.setOnlineSupplementEnabled
  );
  const isFavorite = useFavoritesStore((state) => state.isFavorite);
  const toggleFavorite = useFavoritesStore((state) => state.toggleFavorite);

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [dismissedSongIds, setDismissedSongIds] = useState<Set<string>>(new Set());
  const [activeCategory, _setActiveCategory] = useState<string>("all");
  const [pinnedExplanationId, setPinnedExplanationId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");

  const visibleRecommendation = useMemo(() => {
    const filtered = recommendation.filter((song) => !dismissedSongIds.has(song.id));
    if (activeCategory === "all") return filtered;

    const group = recommendationGroups.find((item) => item.category === activeCategory);
    if (!group) return filtered;

    const groupIds = new Set(group.songs.map((song) => song.id));
    return filtered.filter((song) => groupIds.has(song.id));
  }, [activeCategory, dismissedSongIds, recommendation, recommendationGroups]);

  // 行内实时检索过滤
  const displayedSongs = useMemo(() => {
    if (!searchQuery.trim()) return visibleRecommendation;
    const q = searchQuery.toLowerCase().trim();
    return visibleRecommendation.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        (s.artist && s.artist.toLowerCase().includes(q)) ||
        (s.album && s.album.toLowerCase().includes(q))
    );
  }, [visibleRecommendation, searchQuery]);

  const totalDuration = useMemo(() => {
    return displayedSongs.reduce((acc, s) => acc + (s.duration || 0), 0);
  }, [displayedSongs]);

  // 本批构成：只展示能从数据里算出来的东西（歌手数、没听过的首数），不写装饰性指标。
  const batchComposition = useMemo(() => {
    const playedIds = new Set([
      ...playHistory.map((record) => record.songId),
      ...history.map((song) => song.id),
    ]);
    const artists = new Set(
      displayedSongs
        .map((song) => song.artist?.trim())
        .filter((artist): artist is string => !!artist)
    );
    const unplayed = displayedSongs.filter((song) => !playedIds.has(song.id)).length;
    return { artistCount: artists.size, unplayedCount: unplayed };
  }, [displayedSongs, history, playHistory]);

  const { recommendationReasons, primaryReasonLabels } = useMemo(() => {
    const topArtists = (listeningStats.topArtists || []).slice(0, 5).map((item) => item.artist);
    const topGenres = (listeningStats.genreDistribution || [])
      .slice(0, 5)
      .map((item) => item.genre);
    const recentSongs = history.slice(0, 20).map((song) => ({
      id: song.id,
      title: song.title,
      artist: song.artist,
      album: song.album,
      duration: song.duration,
      cover: song.cover,
      source: "local" as const,
    }));
    const playCounts = new Map(
      (listeningStats.topSongs || []).map((item) => [item.song.id, item.playCount])
    );

    const storedReasonMap = new Map(
      (storedRecommendations || []).map((item) => [item.song.id, item.reasons])
    );

    const songsWithPlayCount = visibleRecommendation.map((song) => ({
      ...song,
      playCount: playCounts.get(song.id) || song.playCount || 0,
    }));

    const generated = generateExplainableRecommendations(
      songsWithPlayCount,
      {
        recentSongs,
        topArtists,
        topGenres,
        skippedSongIds: new Set(),
        mode: recommendationMode || undefined,
      },
      Math.max(visibleRecommendation.length, 20)
    );
    const generatedReasonMap = new Map(generated.map((item) => [item.song.id, item.reasons]));

    const displayMap = new Map<string, ReturnType<typeof buildRecommendationReasonDisplay>>();
    const summaryMap = new Map<string, string>();

    for (const song of visibleRecommendation) {
      const stored = storedReasonMap.get(song.id);
      const rawReasons =
        stored && stored.length > 0 ? stored : generatedReasonMap.get(song.id) || [];
      displayMap.set(song.id, buildRecommendationReasonDisplay(rawReasons.slice(0, 3)));
      const onlineReason = onlineReasons[song.id];
      const topLabel = rawReasons[0]?.label || "";
      summaryMap.set(song.id, onlineReason || topLabel);
    }

    return { recommendationReasons: displayMap, primaryReasonLabels: summaryMap };
  }, [
    history,
    listeningStats,
    visibleRecommendation,
    recommendationMode,
    storedRecommendations,
    onlineReasons,
  ]);

  // Top Hero Track (Rank 01)
  const heroSong = displayedSongs[0] || null;
  const isHeroPlaying = currentSong?.id === heroSong?.id && isPlaying;
  // Sub-tracks (Rank 02 onwards)
  const subTracks = displayedSongs.length > 1 ? displayedSongs.slice(1) : [];

  const [subTracksPage, setSubTracksPage] = useState(0);
  const SUB_TRACKS_PAGE_SIZE = 5;
  const totalSubPages = Math.max(1, Math.ceil(subTracks.length / SUB_TRACKS_PAGE_SIZE));
  const safeSubPage = Math.min(subTracksPage, totalSubPages - 1);
  const visibleSubTracks = subTracks.slice(
    safeSubPage * SUB_TRACKS_PAGE_SIZE,
    (safeSubPage + 1) * SUB_TRACKS_PAGE_SIZE
  );

  useEffect(() => {
    // 翻页归零属派生态同步，静态规则穿透不了调用链
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSubTracksPage(0);
  }, [searchQuery, displayedSongs]);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    setDismissedSongIds(new Set());
    setPinnedExplanationId(null);
    refreshRecommendation();
    showToast("已刷新推荐曲目", "success", 2000);
    setTimeout(() => setIsRefreshing(false), 800);
  }, [refreshRecommendation, showToast]);

  const handleModeChange = (mode: DailyRecommendationMode) => {
    if (switchMode) {
      switchMode(mode);
    }
    showToast(`已切换到「${mode.name}」模式`, "success", 2000);
  };

  const handlePlayAll = () => {
    if (displayedSongs.length > 0) {
      playQueue(displayedSongs, 0);
      showToast(`正在播放每日推荐（共 ${displayedSongs.length} 首）`, "success", 2500);
    }
  };

  // useCallback：它在下面的快捷键 effect 依赖里，非 memo 会让 effect 每轮重新绑定监听
  const handlePlaySong = useCallback(
    (song: Song, index: number) => {
      if (currentSong?.id === song.id) {
        togglePlay();
      } else {
        playQueue(displayedSongs, index);
      }
    },
    [currentSong?.id, togglePlay, playQueue, displayedSongs]
  );

  const handleDismiss = (songId: string) => {
    setDismissedSongIds((current) => new Set([...current, songId]));
    setPinnedExplanationId((current) => (current === songId ? null : current));
    showToast("已从当前推荐中忽略", "info", 1800);
  };

  // 未接线的负反馈入口，_ 前缀标记保留
  const _handleNegativeFeedback = (song: Song) => {
    addNegativeFeedback(song);
    handleDismiss(song.id);
    showToast("已记录，将减少类似风格推荐", "info", 2000);
  };

  const toggleExplanation = (songId: string) => {
    setPinnedExplanationId((current) => (current === songId ? null : songId));
  };

  const handleSaveAsPlaylist = () => {
    if (displayedSongs.length === 0) return;
    const now = new Date();
    const dateStr = `${now.getMonth() + 1}月${now.getDate()}日`;
    const modeStr = recommendationMode?.name || "精选";
    const playlistTitle = `${dateStr} · 每日专属推荐 (${modeStr})`;

    try {
      const STORAGE_KEY = "vibe_custom_playlists_v1";
      const raw = localStorage.getItem(STORAGE_KEY);
      const list = raw ? JSON.parse(raw) : [];
      const newPlaylist = {
        id: `pl-daily-${Date.now()}`,
        title: playlistTitle,
        cover: displayedSongs[0]?.cover || "/default-cover.svg",
        songs: displayedSongs,
        createdAt: Date.now(),
      };
      list.unshift(newPlaylist);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
      showToast(`已保存为歌单《${playlistTitle}》`, "success", 2500);
    } catch {
      showToast("转存歌单失败，请重试", "error", 2000);
    }
  };

  // 桌面端无障碍快捷键监听：[Esc] 退出, [Space] 播放/暂停头牌, [R] 刷新
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === " " && heroSong) {
        e.preventDefault();
        handlePlaySong(heroSong, 0);
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        handleRefresh();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose, heroSong, handlePlaySong, handleRefresh]);

  if (!isOpen) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-5"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.96, opacity: 0, y: 12 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.97, opacity: 0, y: 8 }}
        transition={{ type: "spring", damping: 30, stiffness: 350, mass: 0.8 }}
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-5xl"
      >
        <Surface
          level="float"
          role="dialog"
          aria-modal="true"
          aria-label="Daily Recommendations"
          className="relative flex max-h-[86vh] flex-col overflow-hidden text-fg"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-4 border-b border-line bg-gradient-to-b from-white/[0.04] to-transparent px-6 py-4 backdrop-blur-glass">
            <div className="min-w-0">
              <h2 className="truncate text-title font-semibold text-fg">每日推荐</h2>
              <p className="mt-0.5 truncate text-caption text-fg-tertiary">
                按最近常听歌手、曲风与当前时段筛选
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={handlePlayAll}
                disabled={displayedSongs.length === 0}
                icon={<Play className="h-3.5 w-3.5 fill-current" />}
              >
                全部播放
              </Button>

              <Button
                variant="ghost"
                size="sm"
                onClick={handleRefresh}
                disabled={isRefreshing}
                aria-label="换一批"
                title="换一批推荐 (R)"
                icon={<RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />}
                className="h-8 w-8 px-0"
              />

              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  clearNegativeFeedback();
                  showToast("已重置不感兴趣偏好记录", "success", 2000);
                }}
                aria-label="清除偏好"
                title="重置不感兴趣偏好"
                icon={<ThumbsDown className="h-4 w-4" />}
                className="h-8 w-8 px-0"
              />

              <Button
                variant="ghost"
                size="sm"
                onClick={onClose}
                aria-label="关闭"
                title="关闭 (Esc)"
                icon={<X className="h-4 w-4" />}
                className="h-8 w-8 px-0"
              />
            </div>
          </div>

          {/* Mode Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-3">
            <div className="min-w-0">
              <span className="text-body font-medium text-fg">
                当前时段：{recommendationMode?.name || "精选心境"}
              </span>
              <span className="ml-2 text-caption text-fg-tertiary">
                {recommendationMode?.description || "按当前时段与近期常听筛选"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {AVAILABLE_RECOMMENDATION_MODES.map((mode) => {
                const isCurrent = recommendationMode?.name === mode.name;
                return (
                  <button
                    key={mode.name}
                    type="button"
                    onClick={() => handleModeChange(mode)}
                    className={`rounded-control px-2.5 py-1 text-caption transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                      isCurrent
                        ? "bg-emphasis font-semibold text-emphasis-contrast shadow-glow"
                        : "border border-line bg-surface-content text-fg-secondary backdrop-blur-glass hover:border-line-strong hover:text-fg"
                    }`}
                  >
                    {mode.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Main Body */}
          <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto p-5">
            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-20">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-emphasis" />
                <p className="mt-4 text-body text-fg-secondary">正在生成今日推荐...</p>
              </div>
            ) : !hasRecommendation || !heroSong ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <Disc3 className="mb-3 h-8 w-8 text-fg-tertiary" aria-hidden="true" />
                <h3 className="text-subhead font-semibold text-fg">暂无已收录曲目推荐</h3>
                <p className="mt-1.5 max-w-sm text-body text-fg-secondary">
                  曲库中暂无本地曲目，导入音乐后将自动生成每日推荐。
                </p>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={handleRefresh}
                  icon={<RefreshCw className="h-4 w-4" />}
                  className="mt-5"
                >
                  重新尝试生成
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Featured Pick */}
                <Surface
                  level="content"
                  as="section"
                  className="group relative overflow-hidden border border-line-strong p-5 shadow-raise backdrop-blur-glass transition-shadow hover:shadow-float"
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-white/[0.04] to-transparent"
                  />
                  <div className="relative flex flex-col items-center gap-5 sm:flex-row">
                    <button
                      type="button"
                      onClick={() => handlePlaySong(heroSong, 0)}
                      aria-label={
                        isHeroPlaying ? `暂停 ${heroSong.title}` : `播放 ${heroSong.title}`
                      }
                      className="relative h-28 w-28 shrink-0 overflow-hidden rounded-card border border-line bg-surface-base sm:h-32 sm:w-32"
                    >
                      {heroSong.cover ? (
                        <img
                          src={heroSong.cover}
                          alt={heroSong.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <Music className="h-8 w-8 text-fg-tertiary" aria-hidden="true" />
                        </div>
                      )}
                      <div
                        className={`absolute inset-0 flex items-center justify-center bg-black/50 transition-opacity ${
                          isHeroPlaying ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                        }`}
                      >
                        {isHeroPlaying ? (
                          <Pause className="h-7 w-7 fill-white text-white" aria-hidden="true" />
                        ) : (
                          <Play
                            className="h-7 w-7 translate-x-0.5 fill-white text-white"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    </button>

                    <div className="min-w-0 flex-1 text-center sm:text-left">
                      <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                        <span className="rounded-control border border-amber-400/25 bg-amber-500/12 px-2 py-0.5 text-caption font-medium text-warning">
                          今日首推
                        </span>
                        {recommendationReasons.get(heroSong.id)?.[0] && (
                          <span className="rounded-control border border-sky-400/25 bg-sky-500/12 px-2 py-0.5 text-caption text-info">
                            {recommendationReasons.get(heroSong.id)![0].label}{" "}
                            {recommendationReasons.get(heroSong.id)![0].weightLabel}
                          </span>
                        )}
                        {getRecommendationSourceLabel(heroSong.source) && (
                          <span
                            data-testid={`recommendation-source-${heroSong.id}`}
                            className="rounded-control border border-emerald-400/25 bg-emerald-500/12 px-2 py-0.5 text-caption text-success"
                          >
                            在线 · {getRecommendationSourceLabel(heroSong.source)}
                          </span>
                        )}
                        {isHeroPlaying && (
                          <span className="inline-flex items-center gap-1.5 text-caption font-medium text-success">
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 rounded-full bg-success"
                            />
                            播放中
                          </span>
                        )}
                      </div>

                      <h3 className="mt-2 truncate text-title font-semibold text-fg">
                        {heroSong.title}
                      </h3>
                      <p className="mt-0.5 truncate text-body text-fg-secondary">
                        {heroSong.artist} {heroSong.album ? `· 《${heroSong.album}》` : ""}
                      </p>
                      {primaryReasonLabels.get(heroSong.id) && (
                        <p
                          data-testid={`recommendation-reason-${heroSong.id}`}
                          className="mt-1 truncate text-caption text-fg-tertiary"
                        >
                          推荐理由：{primaryReasonLabels.get(heroSong.id)}
                        </p>
                      )}

                      <div className="mt-4 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handlePlaySong(heroSong, 0)}
                          icon={
                            isHeroPlaying ? (
                              <Pause className="h-3.5 w-3.5 fill-current" />
                            ) : (
                              <Play className="h-3.5 w-3.5 fill-current" />
                            )
                          }
                        >
                          {isHeroPlaying ? "暂停播放" : "立即聆听"}
                        </Button>

                        <button
                          type="button"
                          onClick={() => toggleExplanation(heroSong.id)}
                          aria-expanded={pinnedExplanationId === heroSong.id}
                          aria-controls={`recommendation-reasons-${heroSong.id}`}
                          aria-keyshortcuts="?"
                          className={`inline-flex h-7 items-center gap-1.5 rounded-control border px-2.5 text-caption font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                            pinnedExplanationId === heroSong.id
                              ? "border-emphasis bg-emphasis text-emphasis-contrast"
                              : "border-line bg-surface-base text-fg-secondary hover:text-fg"
                          }`}
                          title="查看推荐理由 (?)"
                        >
                          <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Why this</span>
                        </button>

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavorite(heroSong);
                          }}
                          aria-label={isFavorite(heroSong.id) ? "取消收藏" : "收藏"}
                          icon={
                            <Heart
                              className={`h-3.5 w-3.5 ${
                                isFavorite(heroSong.id) ? "fill-rose-400 text-rose-400" : ""
                              }`}
                            />
                          }
                          className="h-7 w-7 px-0"
                        />

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            insertNext(heroSong);
                            useUIStore
                              .getState()
                              .showToast(`已添加《${heroSong.title}》为下一首播放`, "info", 1800);
                          }}
                          aria-label="下一首播放"
                          title="下一首播放"
                          icon={<ListPlus className="h-3.5 w-3.5" />}
                          className="h-7 w-7 px-0"
                        />

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            addToQueue(heroSong);
                            useUIStore
                              .getState()
                              .showToast(`已将《${heroSong.title}》加入播放列表`, "info", 1800);
                          }}
                          aria-label="加入播放队列"
                          title="加入播放队列"
                          icon={<Plus className="h-3.5 w-3.5" />}
                          className="h-7 w-7 px-0"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Hero Reason Drawer */}
                  <div
                    id={`recommendation-reasons-${heroSong.id}`}
                    aria-hidden={pinnedExplanationId !== heroSong.id}
                    className={`overflow-hidden transition-all duration-200 ${
                      pinnedExplanationId === heroSong.id
                        ? "mt-4 max-h-64 rounded-control border border-line bg-surface-base p-3 opacity-100"
                        : "max-h-0 p-0 opacity-0 group-hover:mt-4 group-hover:max-h-64 group-hover:rounded-control group-hover:border group-hover:border-line group-hover:bg-surface-base group-hover:p-3 group-hover:opacity-100 group-focus-within:mt-4 group-focus-within:max-h-64 group-focus-within:rounded-control group-focus-within:border group-focus-within:border-line group-focus-within:bg-surface-base group-focus-within:p-3 group-focus-within:opacity-100"
                    }`}
                  >
                    <div className="mb-2 flex items-center justify-between gap-3 border-b border-line pb-1.5">
                      <span className="text-caption font-semibold text-fg">推荐理由</span>
                      {pinnedExplanationId === heroSong.id && (
                        <span className="text-caption text-fg-tertiary">已固定展开</span>
                      )}
                    </div>
                    <div className="grid gap-1.5">
                      {(recommendationReasons.get(heroSong.id) || []).map((reason) => (
                        <div
                          key={reason.code}
                          className="flex items-center justify-between gap-3 rounded-control bg-surface-content px-3 py-1.5 text-left"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="text-caption font-semibold text-fg">
                              {reason.label}
                            </span>
                            <span className="ml-2 text-caption text-fg-tertiary">
                              {reason.detail}
                            </span>
                          </div>
                          <span className="shrink-0 font-mono text-caption text-fg-secondary">
                            {reason.weightLabel}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </Surface>

                {/* Similar to Recent Listening + Batch Composition */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  {/* Track List */}
                  <Surface
                    level="content"
                    as="section"
                    className="relative flex flex-col overflow-hidden border border-line-strong p-5 shadow-raise backdrop-blur-glass lg:col-span-8"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="truncate text-subhead font-semibold text-fg">
                            和你最近常听的相近
                          </h3>
                          <span className="shrink-0 text-caption tabular-nums text-fg-tertiary">
                            {subTracks.length} 首
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-caption text-fg-tertiary">
                          按最近常听歌手与曲风筛选
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {totalSubPages > 1 && (
                          <div className="flex items-center gap-1 rounded-control border border-line bg-surface-base px-1.5 py-0.5">
                            <span className="px-1 text-caption tabular-nums text-fg-secondary">
                              {safeSubPage + 1}/{totalSubPages}
                            </span>
                            <button
                              type="button"
                              disabled={safeSubPage === 0}
                              onClick={() => setSubTracksPage((p) => Math.max(0, p - 1))}
                              aria-label="上一页"
                              className="flex h-6 w-6 items-center justify-center rounded-control text-fg-secondary transition-colors hover:bg-white/[0.06] hover:text-fg disabled:opacity-35"
                            >
                              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={safeSubPage >= totalSubPages - 1}
                              onClick={() =>
                                setSubTracksPage((p) => Math.min(totalSubPages - 1, p + 1))
                              }
                              aria-label="下一页"
                              className="flex h-6 w-6 items-center justify-center rounded-control text-fg-secondary transition-colors hover:bg-white/[0.06] hover:text-fg disabled:opacity-35"
                            >
                              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        )}

                        <div className="relative flex items-center">
                          <Search
                            className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-fg-tertiary"
                            aria-hidden="true"
                          />
                          <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="筛选..."
                            aria-label="筛选推荐曲目"
                            className="h-7 w-28 rounded-control border border-line bg-surface-base pl-8 pr-6 text-caption text-fg placeholder:text-fg-tertiary focus:border-emphasis/60 focus:outline-none sm:w-36"
                          />
                          {searchQuery && (
                            <button
                              type="button"
                              onClick={() => setSearchQuery("")}
                              aria-label="清空筛选"
                              className="absolute right-2 text-caption text-fg-tertiary hover:text-fg"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 space-y-1.5">
                      {subTracks.length === 0 ? (
                        <div className="py-8 text-center text-body text-fg-tertiary">
                          {searchQuery ? "未检索到匹配的曲目" : "暂无更多相近曲目"}
                        </div>
                      ) : (
                        visibleSubTracks.map((song) => {
                          const absoluteIndex = displayedSongs.indexOf(song);
                          const reasons = recommendationReasons.get(song.id) || [];
                          const topReason = reasons[0];
                          const primaryReason = primaryReasonLabels.get(song.id);
                          const onlineSourceLabel = getRecommendationSourceLabel(song.source);
                          const isThisPlaying = currentSong?.id === song.id && isPlaying;
                          const isThisCurrent = currentSong?.id === song.id;
                          const isFav = isFavorite(song.id);
                          const isPinned = pinnedExplanationId === song.id;

                          return (
                            <div
                              key={song.id}
                              onClick={() => handlePlaySong(song, absoluteIndex)}
                              className={`group relative flex cursor-pointer flex-col rounded-control border px-3 py-2 transition-all ${
                                isThisCurrent
                                  ? "border-line-strong border-l-2 border-l-emphasis bg-white/[0.10] shadow-raise"
                                  : "border-transparent bg-surface-base/60 hover:border-line hover:bg-white/[0.05]"
                              }`}
                            >
                              <div className="flex items-center gap-3">
                                <span className="w-6 shrink-0 text-center text-caption tabular-nums text-fg-tertiary">
                                  {String(absoluteIndex + 1).padStart(2, "0")}
                                </span>

                                <div className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-control border border-line bg-surface-content">
                                  {song.cover ? (
                                    <img
                                      src={song.cover}
                                      alt={song.title}
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    <Music
                                      className="h-3.5 w-3.5 text-fg-tertiary"
                                      aria-hidden="true"
                                    />
                                  )}
                                  <div
                                    className={`absolute inset-0 flex items-center justify-center bg-black/50 transition-opacity ${
                                      isThisPlaying
                                        ? "opacity-100"
                                        : "opacity-0 group-hover:opacity-100"
                                    }`}
                                  >
                                    {isThisPlaying ? (
                                      <Pause
                                        className="h-3.5 w-3.5 fill-white text-white"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <Play
                                        className="h-3.5 w-3.5 translate-x-0.5 fill-white text-white"
                                        aria-hidden="true"
                                      />
                                    )}
                                  </div>
                                </div>

                                <div className="min-w-0 flex-1">
                                  <h4
                                    className={`truncate text-body ${
                                      isThisCurrent
                                        ? "font-semibold text-fg"
                                        : "font-medium text-fg"
                                    }`}
                                  >
                                    {song.title}
                                  </h4>
                                  <div className="flex items-center gap-1.5 truncate text-caption text-fg-tertiary">
                                    <span className="truncate">{song.artist}</span>
                                    {primaryReason && (
                                      <span
                                        data-testid={`recommendation-reason-${song.id}`}
                                        className="truncate text-fg-secondary"
                                      >
                                        · {primaryReason}
                                      </span>
                                    )}
                                    {onlineSourceLabel && (
                                      <span
                                        data-testid={`recommendation-source-${song.id}`}
                                        className="shrink-0 rounded-control border border-emerald-400/25 bg-emerald-500/12 px-1.5 py-0.5 text-caption text-success"
                                      >
                                        在线 · {onlineSourceLabel}
                                      </span>
                                    )}
                                    {topReason && !primaryReason && (
                                      <span className="shrink-0 font-mono text-caption text-fg-secondary">
                                        {topReason.weightLabel}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {song.duration > 0 && (
                                  <span className="shrink-0 font-mono text-caption tabular-nums text-fg-tertiary">
                                    {formatDuration(song.duration)}
                                  </span>
                                )}

                                <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleExplanation(song.id);
                                    }}
                                    aria-label="查看理由"
                                    title="理由"
                                    icon={<HelpCircle className="h-3.5 w-3.5" />}
                                    className="h-7 w-7 px-0"
                                  />

                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleFavorite(song);
                                    }}
                                    aria-label={isFav ? "取消收藏" : "收藏"}
                                    icon={
                                      <Heart
                                        className={`h-3.5 w-3.5 ${isFav ? "fill-rose-400 text-rose-400" : ""}`}
                                      />
                                    }
                                    className="h-7 w-7 px-0"
                                  />

                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      insertNext(song);
                                      useUIStore
                                        .getState()
                                        .showToast(`下一首播放《${song.title}》`, "info", 1500);
                                    }}
                                    aria-label="下一首播放"
                                    title="下一首播放"
                                    icon={<ListPlus className="h-3.5 w-3.5" />}
                                    className="h-7 w-7 px-0"
                                  />
                                </div>
                              </div>

                              {isPinned && (
                                <div className="mt-2 rounded-control border border-line bg-surface-content p-2.5 text-caption">
                                  {reasons.map((r) => (
                                    <div
                                      key={r.code}
                                      className="flex items-center justify-between gap-2 py-0.5"
                                    >
                                      <span className="text-fg-secondary">{r.label}</span>
                                      <span className="font-mono text-fg">{r.weightLabel}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </Surface>

                  {/* Batch Composition & Online Supplement */}
                  <Surface
                    level="content"
                    as="aside"
                    data-testid="recommendation-batch-composition"
                    className="relative flex flex-col justify-between overflow-hidden border border-line-strong p-5 shadow-raise backdrop-blur-glass transition-shadow hover:shadow-float lg:col-span-4"
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-white/[0.04] to-transparent"
                    />
                    <div className="relative">
                      <h3 className="text-subhead font-semibold text-fg">本批构成</h3>
                      <dl className="mt-4 grid grid-cols-3 gap-3">
                        <div className="rounded-control border border-line bg-surface-base/60 p-2.5">
                          <dt className="text-caption text-fg-tertiary">首数</dt>
                          <dd className="mt-1 text-title font-semibold tabular-nums text-fg">
                            {displayedSongs.length}
                          </dd>
                        </div>
                        <div className="rounded-control border border-sky-400/20 bg-sky-500/10 p-2.5">
                          <dt className="text-caption text-info/80">歌手</dt>
                          <dd className="mt-1 text-title font-semibold tabular-nums text-info">
                            {batchComposition.artistCount}
                          </dd>
                        </div>
                        <div className="rounded-control border border-emerald-400/20 bg-emerald-500/10 p-2.5">
                          <dt className="text-caption text-success/80">近期没听过</dt>
                          <dd className="mt-1 text-title font-semibold tabular-nums text-success">
                            {batchComposition.unplayedCount}
                          </dd>
                        </div>
                      </dl>
                    </div>

                    <div className="mt-6 flex items-center justify-between gap-3 border-t border-line pt-4">
                      <div className="min-w-0">
                        <div className="text-body font-medium text-fg">在线补充候选</div>
                        <div className="mt-0.5 text-caption text-fg-tertiary">
                          本地曲库少于 20 首时补充同歌手或同专辑曲目
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={onlineSupplementEnabled}
                        aria-label="在线补充候选"
                        onClick={() => {
                          const next = !onlineSupplementEnabled;
                          setOnlineSupplementEnabled?.(next);
                          showToast(
                            next ? "已开启在线补充候选" : "已关闭在线补充候选",
                            "info",
                            1800
                          );
                        }}
                        className={`relative h-6 w-11 shrink-0 rounded-full border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                          onlineSupplementEnabled
                            ? "border-emerald-400/40 bg-emerald-500/25 shadow-glow"
                            : "border-line bg-surface-base"
                        }`}
                      >
                        <span
                          className={`block h-4 w-4 rounded-full transition-transform ${
                            onlineSupplementEnabled
                              ? "translate-x-5 bg-success"
                              : "translate-x-1 bg-fg-secondary"
                          }`}
                        />
                      </button>
                    </div>
                  </Surface>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between gap-4 border-t border-line px-6 py-3 text-caption text-fg-tertiary">
            <span className="truncate tabular-nums">
              共 {displayedSongs.length} 首 · 约 {formatDuration(totalDuration)}
            </span>

            <div className="flex shrink-0 items-center gap-3">
              <Button
                variant="secondary"
                size="sm"
                onClick={handleSaveAsPlaylist}
                disabled={displayedSongs.length === 0}
                icon={<FolderPlus className="h-3.5 w-3.5" />}
                title="转存为歌单"
              >
                转存为歌单
              </Button>
              <span className="hidden text-caption text-fg-tertiary sm:inline-block">
                [Space] 播放 · [?] 理由 · [R] 换一批 · [Esc] 关闭
              </span>
            </div>
          </div>
        </Surface>
      </motion.div>
    </motion.div>
  );
};
