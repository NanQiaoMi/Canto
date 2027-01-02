"use client";

import { useCallback } from "react";
import {
  peekListeningHistory,
  saveListeningHistory,
  startOfMonth,
  startOfWeek,
  type ListeningRecord,
} from "@/lib/stats/listeningHistory";

export type { ListeningRecord };

export interface ArtistStats {
  artist: string;
  playCount: number;
  totalListenTime: number;
  songs: Set<string>;
}

/** 读听歌排行。记录由播放流程写（store/actions/listeningRecordActions），这里不计数。 */
export const useListeningHistory = () => {
  const getWeeklyRanking = useCallback((): ListeningRecord[] => {
    const history = peekListeningHistory();
    const weekStart = startOfWeek(Date.now());

    return Object.values(history)
      .filter((record) => record.lastPlayedAt >= weekStart)
      .sort((a, b) => b.weekPlayCount - a.weekPlayCount)
      .slice(0, 20);
  }, []);

  const getMonthlyRanking = useCallback((): ListeningRecord[] => {
    const history = peekListeningHistory();
    const monthStart = startOfMonth(Date.now());

    return Object.values(history)
      .filter((record) => record.lastPlayedAt >= monthStart)
      .sort((a, b) => b.monthPlayCount - a.monthPlayCount)
      .slice(0, 20);
  }, []);

  const getArtistRanking = useCallback((period: "week" | "month" = "week"): ArtistStats[] => {
    const history = peekListeningHistory();
    const artistMap = new Map<string, ArtistStats>();
    const cutoffTime = period === "week" ? startOfWeek(Date.now()) : startOfMonth(Date.now());

    Object.values(history)
      .filter((record) => record.lastPlayedAt >= cutoffTime)
      .forEach((record) => {
        const artist = record.song.artist || "Unknown Artist";
        if (artistMap.has(artist)) {
          const stats = artistMap.get(artist)!;
          stats.playCount += period === "week" ? record.weekPlayCount : record.monthPlayCount;
          stats.totalListenTime += record.totalListenTime;
          stats.songs.add(record.songId);
        } else {
          artistMap.set(artist, {
            artist,
            playCount: period === "week" ? record.weekPlayCount : record.monthPlayCount,
            totalListenTime: record.totalListenTime,
            songs: new Set([record.songId]),
          });
        }
      });

    return Array.from(artistMap.values())
      .sort((a, b) => b.playCount - a.playCount)
      .slice(0, 20);
  }, []);

  const getTopArtists = useCallback(
    (period: "week" | "month" = "week"): ArtistStats[] => {
      return getArtistRanking(period);
    },
    [getArtistRanking]
  );

  const getPlayCount = useCallback((songId: string): number => {
    const history = peekListeningHistory();
    return history[songId]?.playCount || 0;
  }, []);

  const getLastPlayedAt = useCallback((songId: string): number | null => {
    const history = peekListeningHistory();
    return history[songId]?.lastPlayedAt || null;
  }, []);

  const clearHistory = useCallback(() => {
    saveListeningHistory({});
  }, []);

  return {
    getWeeklyRanking,
    getMonthlyRanking,
    getTopArtists,
    getArtistRanking,
    getPlayCount,
    getLastPlayedAt,
    clearHistory,
  };
};
