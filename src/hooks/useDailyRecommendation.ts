"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Song } from "@/types/song";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import { useQueueStore } from "@/store/queueStore";
import { useStatsAchievementsStore } from "@/store/statsAchievementsStore";
import { useRecommendationStore } from "@/store/recommendationStore";
import {
  generateDailyRecommendationGroups,
  getDailyRecommendationMode,
  AVAILABLE_RECOMMENDATION_MODES,
  type DailyRecommendationGroup,
  type DailyRecommendationMode,
} from "@/utils/recommendationLogic";
import { useEmotionStore } from "@/store/emotionStore";
import { collectRecommendationInputs } from "@/lib/recommendation/inputs";
import { formatLocalDateKey } from "@/lib/recommendation/freshness";
import {
  MIN_LOCAL_RECOMMENDATION_CANDIDATES,
  fetchOnlineSupplementCandidates,
  isOnlineRecommendationSong,
} from "@/lib/recommendation/onlineSupplement";
import { playQueue } from "@/store/actions/playbackActions";
import {
  getFavoriteSongs,
  getNegativeFeedback,
  refreshRecommendations,
} from "@/store/actions/recommendationActions";

export interface DailyRecommendation {
  songIds: string[];
  generatedAt: number;
  lastUpdated: string;
  onlineSongs?: Song[];
  onlineReasons?: Record<string, string>;
}

const RECOMMENDATION_KEY = "daily_recommendation";

interface CachedDailyRecommendation {
  songIds: string[];
  onlineSongs: Song[];
  onlineReasons: Record<string, string>;
}

export const useDailyRecommendation = () => {
  const songs = usePlaylistStore(selectSongs);
  const history = useQueueStore((state) => state.history);
  const listeningStats = useStatsAchievementsStore((state) => state.listeningStats);
  const onlineSupplementEnabled = useRecommendationStore((state) => state.onlineSupplementEnabled);

  const [recommendationSongIds, setRecommendationSongIds] = useState<string[]>([]);
  const [onlineSongs, setOnlineSongs] = useState<Song[]>([]);
  const [onlineReasons, setOnlineReasons] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);

  const lastLoadedDateRef = useRef<string>("");
  const supplementAbortRef = useRef<AbortController | null>(null);

  const getToday = useCallback((): string => formatLocalDateKey(), []);

  const loadRecommendationFromStorage = useCallback((): CachedDailyRecommendation | null => {
    if (typeof window === "undefined") return null;

    try {
      const data = localStorage.getItem(RECOMMENDATION_KEY);
      if (!data) return null;

      const parsed = JSON.parse(data);
      const today = getToday();

      if (parsed.songs && !parsed.songIds) {
        console.warn("Clearing old large daily recommendation format");
        localStorage.removeItem(RECOMMENDATION_KEY);
        return null;
      }

      if (parsed.lastUpdated === today && Array.isArray(parsed.songIds)) {
        return {
          songIds: parsed.songIds,
          onlineSongs: Array.isArray(parsed.onlineSongs) ? parsed.onlineSongs : [],
          onlineReasons:
            parsed.onlineReasons && typeof parsed.onlineReasons === "object"
              ? parsed.onlineReasons
              : {},
        };
      }
      return null;
    } catch (error) {
      console.error("Failed to load recommendation:", error);
      localStorage.removeItem(RECOMMENDATION_KEY);
      return null;
    }
  }, [getToday]);

  const saveRecommendationToStorage = useCallback(
    (
      songIds: string[],
      extraOnlineSongs: Song[] = [],
      extraOnlineReasons: Record<string, string> = {}
    ) => {
      if (typeof window === "undefined") return;

      try {
        const dataToSave: DailyRecommendation = {
          songIds,
          generatedAt: Date.now(),
          lastUpdated: getToday(),
          ...(extraOnlineSongs.length > 0 ? { onlineSongs: extraOnlineSongs } : {}),
          ...(Object.keys(extraOnlineReasons).length > 0
            ? { onlineReasons: extraOnlineReasons }
            : {}),
        };
        localStorage.setItem(RECOMMENDATION_KEY, JSON.stringify(dataToSave));
      } catch (error) {
        console.error("Failed to save recommendation:", error);
      }
    },
    [getToday]
  );

  const getTopArtists = useCallback((): { artist: string; playCount: number }[] => {
    const artistCounts = new Map<string, number>();

    history.forEach((song) => {
      if (song.artist) {
        artistCounts.set(song.artist, (artistCounts.get(song.artist) || 0) + 1);
      }
    });

    listeningStats.topArtists?.forEach((item) => {
      if (item.artist) {
        artistCounts.set(item.artist, (artistCounts.get(item.artist) || 0) + item.playCount);
      }
    });

    return Array.from(artistCounts.entries())
      .map(([artist, playCount]) => ({ artist, playCount }))
      .sort((a, b) => b.playCount - a.playCount);
  }, [history, listeningStats]);

  const [recommendationGroups, setRecommendationGroups] = useState<DailyRecommendationGroup[]>([]);
  const [recommendationMode, setRecommendationMode] = useState<DailyRecommendationMode | null>(
    null
  );

  const [batchOffset, setBatchOffset] = useState<number>(0);

  const buildContext = useCallback(
    (customMode?: DailyRecommendationMode) => {
      const topArtists = getTopArtists()
        .slice(0, 5)
        .map((a) => a.artist);
      const topGenres = (listeningStats.genreDistribution || []).slice(0, 5).map((g) => g.genre);
      const recentSongs = history.slice(0, 20).map((s) => ({
        id: s.id,
        title: s.title,
        artist: s.artist,
        album: s.album,
        duration: s.duration,
        cover: s.cover,
        source: "local" as const,
      }));
      const activeMode = customMode || getDailyRecommendationMode();
      const favorites = getFavoriteSongs();
      const favoriteSongIds = new Set<string>(favorites.map((f: Song) => f.id));

      return {
        recentSongs,
        topArtists,
        topGenres,
        skippedSongIds: new Set<string>(),
        favoriteSongIds,
        mode: activeMode,
      };
    },
    [getTopArtists, history, listeningStats]
  );

  const generateRecommendationInternal = useCallback(
    (
      customMode?: DailyRecommendationMode,
      excludeIds?: Set<string>,
      offset: number = 0,
      extraSongs: Song[] = []
    ): string[] => {
      const candidatePool = extraSongs.length > 0 ? [...songs, ...extraSongs] : songs;
      if (candidatePool.length === 0) return [];

      const negativeFeedback = getNegativeFeedback();
      const negSongIds = new Set(negativeFeedback.map((f) => f.songId));
      const negArtists = new Set(
        negativeFeedback.filter((f) => f.artist).map((f) => f.artist?.toLowerCase().trim())
      );
      const negGenres = new Set(
        negativeFeedback.filter((f) => f.genre).map((f) => f.genre?.toLowerCase().trim())
      );

      const filteredSongs = candidatePool.filter((s) => {
        if (negSongIds.has(s.id)) return false;
        if (s.artist && negArtists.has(s.artist.toLowerCase().trim())) return false;
        if (s.genre && negGenres.has(s.genre.toLowerCase().trim())) return false;
        return true;
      });
      const sourceSongs = filteredSongs.length > 0 ? filteredSongs : candidatePool;

      const playCounts = new Map(
        (listeningStats.topSongs || []).map((item) => [item.song.id, item.playCount])
      );

      const songsWithCount = sourceSongs.map((song) => ({
        ...song,
        playCount: playCounts.get(song.id) || 0,
        lastPlayedAt: history.find((h) => h.id === song.id) ? Date.now() : undefined,
        addedAt: song.addedAt,
      }));

      const context = buildContext(customMode);
      const result = generateDailyRecommendationGroups(
        songsWithCount,
        context,
        context.mode,
        extraSongs.length > 0 ? 4 : 2,
        excludeIds,
        offset
      );

      const baseSongs = collectRecommendationInputs({
        getPlaylists: usePlaylistStore.getState,
        getEmotionTags: useEmotionStore.getState,
        getHistory: useQueueStore.getState,
      }).songs;
      refreshRecommendations(
        extraSongs.length > 0 ? [...baseSongs, ...extraSongs] : baseSongs,
        context
      );

      setRecommendationGroups(result.groups);
      setRecommendationMode(result.mode);
      const maxBatchSize = extraSongs.length > 0 ? 10 : 6;
      return result.orderedSongs.slice(0, maxBatchSize).map((s) => s.id);
    },
    [songs, history, listeningStats, buildContext]
  );

  const supplementOnlineIfNeeded = useCallback(
    async (customMode?: DailyRecommendationMode, excludeIds?: Set<string>, offset: number = 0) => {
      if (!onlineSupplementEnabled || songs.length >= MIN_LOCAL_RECOMMENDATION_CANDIDATES) {
        return;
      }

      if (supplementAbortRef.current) {
        supplementAbortRef.current.abort();
      }
      const controller = new AbortController();
      supplementAbortRef.current = controller;

      const negativeFeedback = getNegativeFeedback();
      const context = buildContext(customMode);
      try {
        const candidates = await fetchOnlineSupplementCandidates({
          localSongs: songs,
          topArtists: context.topArtists,
          recentSongs: context.recentSongs,
          dismissedSongIds: excludeIds ? Array.from(excludeIds) : [],
          negativeSongIds: negativeFeedback.map((f) => f.songId),
          negativeArtists: negativeFeedback
            .map((f) => f.artist)
            .filter((artist): artist is string => Boolean(artist)),
          enabled: onlineSupplementEnabled,
          signal: controller.signal,
        });

        if (controller.signal.aborted || candidates.length === 0) return;

        const fetchedSongs = candidates.map((item) => item.song);
        const fetchedReasons = Object.fromEntries(
          candidates.map((item) => [item.song.id, item.reasonLabel])
        );
        const mergedIds = generateRecommendationInternal(
          customMode,
          excludeIds,
          offset,
          fetchedSongs
        );
        const keptOnline = fetchedSongs.filter((song) => mergedIds.includes(song.id));

        setOnlineSongs(keptOnline);
        setOnlineReasons(fetchedReasons);
        setRecommendationSongIds(mergedIds);
        saveRecommendationToStorage(mergedIds, keptOnline, fetchedReasons);
      } catch {
        // 在线补充失败时静默保留本地推荐，不中断界面
      }
    },
    [
      onlineSupplementEnabled,
      songs,
      buildContext,
      generateRecommendationInternal,
      saveRecommendationToStorage,
    ]
  );

  const recommendation = useMemo(() => {
    const songMap = new Map<string, Song>();
    songs.forEach((song) => songMap.set(song.id, song));
    if (onlineSupplementEnabled) {
      onlineSongs.forEach((song) => {
        if (!songMap.has(song.id)) songMap.set(song.id, song);
      });
    }
    return recommendationSongIds
      .map((id) => songMap.get(id))
      .filter((song): song is Song => song !== undefined)
      .filter((song) => onlineSupplementEnabled || !isOnlineRecommendationSong(song));
  }, [recommendationSongIds, songs, onlineSongs, onlineSupplementEnabled]);

  const loadRecommendation = useCallback(() => {
    setIsLoading(true);
    const today = getToday();
    lastLoadedDateRef.current = today;

    // Auto-clean stale recommendation cache (not from today)
    try {
      const raw = typeof window !== "undefined" ? localStorage.getItem(RECOMMENDATION_KEY) : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.lastUpdated && parsed.lastUpdated !== today) {
          localStorage.removeItem(RECOMMENDATION_KEY);
        }
      }
    } catch {
      localStorage.removeItem(RECOMMENDATION_KEY);
    }

    const cached = loadRecommendationFromStorage();

    if (cached && cached.songIds.length > 0) {
      const songIdSet = new Set(songs.map((s) => s.id));
      const cachedOnline = onlineSupplementEnabled ? cached.onlineSongs : [];
      cachedOnline.forEach((s) => songIdSet.add(s.id));
      const validCached = cached.songIds.filter((id) => songIdSet.has(id));
      if (validCached.length > 0) {
        setOnlineSongs(cachedOnline);
        setOnlineReasons(onlineSupplementEnabled ? cached.onlineReasons : {});
        setRecommendationSongIds(validCached);
        setIsLoading(false);
        if (
          onlineSupplementEnabled &&
          songs.length < MIN_LOCAL_RECOMMENDATION_CANDIDATES &&
          cachedOnline.length === 0
        ) {
          void supplementOnlineIfNeeded(undefined, undefined, batchOffset);
        }
        return;
      }
    }

    setOnlineSongs([]);
    setOnlineReasons({});
    const newSongIds = generateRecommendationInternal(undefined, undefined, batchOffset);
    saveRecommendationToStorage(newSongIds);
    setRecommendationSongIds(newSongIds);
    setIsLoading(false);
    void supplementOnlineIfNeeded(undefined, undefined, batchOffset);
  }, [
    loadRecommendationFromStorage,
    generateRecommendationInternal,
    saveRecommendationToStorage,
    supplementOnlineIfNeeded,
    songs,
    onlineSupplementEnabled,
    getToday,
    batchOffset,
  ]);

  const refreshRecommendation = useCallback(() => {
    setIsLoading(true);

    if (typeof window !== "undefined") {
      localStorage.removeItem(RECOMMENDATION_KEY);
    }

    const nextOffset = batchOffset + 1;
    setBatchOffset(nextOffset);

    // 记录当前展示的曲目 ID，换一批时优先排除并轮换
    const currentExcludeIds = new Set(recommendationSongIds);

    setTimeout(() => {
      setOnlineSongs([]);
      setOnlineReasons({});
      const newSongIds = generateRecommendationInternal(undefined, currentExcludeIds, nextOffset);
      saveRecommendationToStorage(newSongIds);
      setRecommendationSongIds(newSongIds);
      setIsLoading(false);
      void supplementOnlineIfNeeded(undefined, currentExcludeIds, nextOffset);
    }, 150);
  }, [
    batchOffset,
    recommendationSongIds,
    generateRecommendationInternal,
    saveRecommendationToStorage,
    supplementOnlineIfNeeded,
  ]);

  useEffect(() => {
    queueMicrotask(loadRecommendation);
  }, [loadRecommendation]);

  useEffect(() => {
    if (songs.length > 0 && recommendationSongIds.length === 0) {
      // 首次有歌单时自动补一次推荐，属与外部 store 同步的初始化
      // eslint-disable-next-line react-hooks/set-state-in-effect
      loadRecommendation();
    }
  }, [songs.length, recommendationSongIds.length, loadRecommendation]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && lastLoadedDateRef.current !== getToday()) {
        loadRecommendation();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      supplementAbortRef.current?.abort();
    };
  }, [getToday, loadRecommendation]);

  const playAll = useCallback(
    (startIndex: number = 0) => {
      if (!recommendation || recommendation.length === 0) return;

      playQueue(recommendation, startIndex);
    },
    [recommendation]
  );

  const switchMode = useCallback(
    (newMode: DailyRecommendationMode) => {
      if (typeof window !== "undefined") {
        localStorage.removeItem(RECOMMENDATION_KEY);
      }
      setIsLoading(true);
      setTimeout(() => {
        setOnlineSongs([]);
        setOnlineReasons({});
        // 必须把所选模式传进去：generateRecommendationInternal 的形参 customMode
        // 会遮蔽同名 state，不传参就会落到 getDailyRecommendationMode() 的时段默认值，
        // 用户点的模式等于没生效（原实现把新模式写进了一个没人读的 state）。
        const newSongIds = generateRecommendationInternal(newMode);
        saveRecommendationToStorage(newSongIds);
        setRecommendationSongIds(newSongIds);
        setIsLoading(false);
        void supplementOnlineIfNeeded(newMode);
      }, 100);
    },
    [generateRecommendationInternal, saveRecommendationToStorage, supplementOnlineIfNeeded]
  );

  return {
    recommendation,
    isLoading,
    refreshRecommendation,
    switchMode,
    playAll,
    hasRecommendation: recommendation && recommendation.length > 0,
    recommendationGroups,
    recommendationMode,
    availableModes: AVAILABLE_RECOMMENDATION_MODES,
    onlineReasons,
  };
};
