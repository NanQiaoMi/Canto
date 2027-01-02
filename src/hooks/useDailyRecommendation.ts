"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toSavedSong } from "@/lib/library/savedPlaylists";
import { formatLocalDateKey } from "@/lib/recommendation/freshness";
import { pickPlayable } from "@/lib/recommendation/pickPlayable";
import type { Candidate } from "@/lib/recommendation/candidates";
import { canPlay } from "@/services/playability";
import { explainSongs, rankDaily } from "@/store/actions/candidateActions";
import { usePlaylistStore } from "@/store/playlistStore";
import { useRecommendationStore } from "@/store/recommendationStore";
import type { Song } from "@/types/song";
import {
  AVAILABLE_RECOMMENDATION_MODES,
  getDailyRecommendationMode,
  type DailyRecommendationMode,
} from "@/utils/recommendationLogic";

export interface DailyRecommendation {
  songIds: string[];
  generatedAt: number;
  lastUpdated: string;
  onlineSongs?: Song[];
  onlineReasons?: Record<string, string>;
  /** 试过、放不了的数量。没有这一项的是旧版本没试过的推荐，不再使用 */
  failed?: number;
  modeName?: string;
}

const RECOMMENDATION_KEY = "daily_recommendation";
export const DAILY_COUNT = 12;
const NO_SONGS: Song[] = [];

interface Batch {
  songs: Song[];
  reasons: Record<string, string>;
  failed: number;
  mode: DailyRecommendationMode;
}

function readSaved(): Batch | null {
  try {
    const saved = JSON.parse(
      localStorage.getItem(RECOMMENDATION_KEY) ?? "null"
    ) as DailyRecommendation | null;
    if (saved?.lastUpdated !== formatLocalDateKey() || typeof saved.failed !== "number")
      return null;
    const songs = saved.onlineSongs ?? [];
    if (songs.length === 0) return null;
    const mode =
      AVAILABLE_RECOMMENDATION_MODES.find(({ name }) => name === saved.modeName) ??
      getDailyRecommendationMode();
    return { songs, reasons: saved.onlineReasons ?? {}, failed: saved.failed, mode };
  } catch {
    return null;
  }
}

function save({ songs, reasons, failed, mode }: Batch): void {
  const data: DailyRecommendation = {
    songIds: songs.map(({ id }) => id),
    generatedAt: Date.now(),
    lastUpdated: formatLocalDateKey(),
    onlineSongs: songs.map(toSavedSong),
    onlineReasons: reasons,
    failed,
    modeName: mode.name,
  };
  try {
    localStorage.setItem(RECOMMENDATION_KEY, JSON.stringify(data));
  } catch (error) {
    // 存不下只影响下次打开要重新挑
    console.warn("[每日推荐] 没存下:", error);
  }
}

const toBatch = (found: Candidate[], failed: number, mode: DailyRecommendationMode): Batch => ({
  songs: found.map(({ song }) => song),
  reasons: Object.fromEntries(
    found.filter(({ reason }) => reason).map(({ song, reason }) => [song.id, reason])
  ),
  failed,
  mode,
});

/** 打开面板时挑今天的歌：排好先后，逐首试过能放才拿出来。 */
export const useDailyRecommendation = (isOpen: boolean) => {
  const isLibraryReady = usePlaylistStore(
    ({ libraryLoadStatus }) => libraryLoadStatus === "ready" || libraryLoadStatus === "error"
  );
  const online = useRecommendationStore((state) => state.onlineSupplementEnabled);
  const [batch, setBatch] = useState<Batch | null>(null);
  const [isPicking, setIsPicking] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const job = useRef<AbortController | null>(null);
  const madeFor = useRef<{ day: string; online: boolean } | null>(null);
  const round = useRef(0);

  const pick = useCallback(
    async (mode: DailyRecommendationMode, exclude: ReadonlySet<string>) => {
      job.current?.abort();
      const controller = new AbortController();
      const { signal } = controller;
      job.current = controller;
      madeFor.current = { day: formatLocalDateKey(), online };
      setBatch(toBatch([], 0, mode));
      setProblems([]);
      setIsPicking(true);
      try {
        const pool = await rankDaily({ mode, exclude, batch: round.current, online, signal });
        if (signal.aborted) return;
        setProblems(pool.problems);
        const { found, failed } = await pickPlayable(pool.candidates, DAILY_COUNT, {
          songOf: ({ song }) => song,
          canPlay,
          signal,
          onProgress: (progress) => {
            if (!signal.aborted) setBatch(toBatch(progress.found, progress.failed, mode));
          },
        });
        if (signal.aborted) return;
        const result = toBatch(found, failed, mode);
        setBatch(result);
        if (found.length > 0) save(result);
      } catch (error) {
        if (!signal.aborted) console.warn("[每日推荐] 没挑出来:", error);
      } finally {
        if (!signal.aborted) setIsPicking(false);
      }
    },
    [online]
  );

  useEffect(() => {
    if (!isOpen || !isLibraryReady) return;
    const day = formatLocalDateKey();
    const made = madeFor.current;
    if (made?.day === day && made.online === online) return;
    const saved = made ? null : readSaved();
    queueMicrotask(() => {
      if (saved) {
        madeFor.current = { day, online };
        setBatch(saved);
      } else void pick(getDailyRecommendationMode(), new Set());
    });
  }, [isOpen, isLibraryReady, online, pick]);

  // 关掉面板就不再试歌；没挑完的下次打开重新挑
  useEffect(() => {
    if (isOpen) return;
    if (job.current && !job.current.signal.aborted && isPicking) {
      job.current.abort();
      madeFor.current = null;
      queueMicrotask(() => setIsPicking(false));
    }
  }, [isOpen, isPicking]);
  useEffect(() => () => job.current?.abort(), []);

  const refreshRecommendation = useCallback(() => {
    round.current += 1;
    const seen = new Set((batch?.songs ?? []).map(({ id }) => id));
    void pick(batch?.mode ?? getDailyRecommendationMode(), seen);
  }, [batch, pick]);

  const switchMode = useCallback(
    (mode: DailyRecommendationMode) => void pick(mode, new Set()),
    [pick]
  );

  /** 每首能查到的理由；查不到的是空的 */
  const reasons = useMemo(() => explainSongs(batch?.songs ?? [], batch?.reasons ?? {}), [batch]);

  return {
    recommendation: batch?.songs ?? NO_SONGS,
    reasons,
    failedCount: batch?.failed ?? 0,
    recommendationMode: batch?.mode ?? null,
    /** 还在找歌；已经找到的会先出现 */
    isLoading: isPicking || (isOpen && !batch),
    problems,
    refreshRecommendation,
    switchMode,
  };
};
