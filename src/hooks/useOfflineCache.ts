"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import { isLocalSong } from "@/lib/search/onlineSearch";
import { createSignal } from "@/lib/state/signal";
import { Song } from "@/types/song";
import {
  saveMusicFile,
  deleteStoredMusic,
  deleteStoredMusics,
  StoredMusic,
} from "@/services/localMusicStorage";
import { readLibraryInfos } from "@/services/pendingRemovals";

const CACHE_STATUS_KEY = "offline_cache_status";

/** 一口气全存时存到第几首；离开这一页再回来也接得上。null 是没在存 */
export const savingAll = createSignal<{ done: number; total: number } | null>(null);

/** 网上的歌。收进曲库的有些没有地址，放的时候才取 */
export const isOnlineSong = (song: Song): boolean =>
  !song.audioUrl?.startsWith("stored://") && Boolean(song.audioUrl || !isLocalSong(song));

/** 有网上地址、能存到这台电脑的 */
export const canCache = ({ audioUrl }: Song): boolean =>
  Boolean(audioUrl && !/^(stored|offline|cached):/.test(audioUrl));

export interface CacheStatus {
  songId: string;
  cached: boolean;
  cachedAt?: number;
  size?: number;
}

export interface OfflineCacheStats {
  totalCached: number;
  totalSize: number;
  cachedSongs: string[];
}

export const useOfflineCache = () => {
  const songs = usePlaylistStore(selectSongs);
  /** 导入的歌和缓存存在同一处。只有曲库里网上的歌才算缓存，导入的绝不能当缓存删 */
  const onlineIds = useMemo(() => new Set(songs.filter(isOnlineSong).map(({ id }) => id)), [songs]);
  const [cacheStatus, setCacheStatus] = useState<Record<string, CacheStatus>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [isCaching, setIsCaching] = useState<string | null>(null);

  const loadCacheStatus = useCallback(async () => {
    try {
      const stored = localStorage.getItem(CACHE_STATUS_KEY);
      const newStatus: Record<string, CacheStatus> = stored ? JSON.parse(stored) : {};

      const storedMusic = await readLibraryInfos();

      storedMusic.forEach((music) => {
        newStatus[music.id] = {
          songId: music.id,
          cached: true,
          cachedAt: music.addedAt,
          size: music.fileSize,
        };
      });

      setCacheStatus(newStatus);
    } catch (error) {
      console.error("Error loading cache status:", error);
    }
  }, []);

  // 全部存完时再读一遍：中途离开过这一页的，存好的也要认得出来
  const isSavingAll = savingAll.use() !== null;
  useEffect(() => {
    if (isSavingAll) return;
    const timeout = window.setTimeout(() => {
      void loadCacheStatus();
    }, 0);

    return () => window.clearTimeout(timeout);
  }, [loadCacheStatus, isSavingAll]);

  const saveCacheStatus = useCallback((status: Record<string, CacheStatus>) => {
    try {
      localStorage.setItem(CACHE_STATUS_KEY, JSON.stringify(status));
    } catch (error) {
      console.error("Error saving cache status:", error);
    }
  }, []);

  /** 从最新的那份改起：连着存几首时，前面存好的不能被后面的盖掉 */
  const changeCacheStatus = useCallback(
    (change: (now: Record<string, CacheStatus>) => Record<string, CacheStatus>) =>
      setCacheStatus((now) => {
        const next = change(now);
        saveCacheStatus(next);
        return next;
      }),
    [saveCacheStatus]
  );

  const cacheSong = useCallback(
    async (song: Song): Promise<boolean> => {
      if (!song.audioUrl || song.audioUrl.startsWith("stored://")) {
        return false;
      }

      setIsCaching(song.id);

      try {
        const response = await fetch(song.audioUrl);
        if (!response.ok) {
          throw new Error("Failed to fetch audio");
        }

        const arrayBuffer = await response.arrayBuffer();

        const storedMusic: StoredMusic = {
          id: song.id,
          fileData: arrayBuffer,
          fileType: response.headers.get("Content-Type") || "audio/mpeg",
          fileName: `${song.title} - ${song.artist}.mp3`,
          title: song.title,
          artist: song.artist,
          album: song.album || "",
          duration: song.duration,
          coverData: song.cover,
          lyrics: song.lyrics,
          addedAt: Date.now(),
        };

        await saveMusicFile(storedMusic);

        const saved = {
          songId: song.id,
          cached: true,
          cachedAt: Date.now(),
          size: arrayBuffer.byteLength,
        };
        changeCacheStatus((now) => ({ ...now, [song.id]: saved }));

        return true;
      } catch (error) {
        console.error("Error caching song:", error);
        return false;
      } finally {
        setIsCaching(null);
      }
    },
    [changeCacheStatus]
  );

  const removeCachedSong = useCallback(
    async (songId: string): Promise<boolean> => {
      if (!onlineIds.has(songId)) return false;
      try {
        await deleteStoredMusic(songId);

        changeCacheStatus(({ [songId]: _gone, ...rest }) => rest);

        return true;
      } catch (error) {
        console.error("Error removing cached song:", error);
        return false;
      }
    },
    [changeCacheStatus, onlineIds]
  );

  const isSongCached = useCallback(
    (songId: string): boolean => {
      return (onlineIds.has(songId) && cacheStatus[songId]?.cached) || false;
    },
    [cacheStatus, onlineIds]
  );

  const getCacheStats = useCallback((): OfflineCacheStats => {
    const cachedSongs: string[] = [];
    let totalSize = 0;

    Object.values(cacheStatus).forEach((status) => {
      if (status.cached && onlineIds.has(status.songId)) {
        cachedSongs.push(status.songId);
        totalSize += status.size || 0;
      }
    });

    return {
      totalCached: cachedSongs.length,
      totalSize,
      cachedSongs,
    };
  }, [cacheStatus, onlineIds]);

  const formatSize = useCallback((bytes: number): string => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  }, []);

  const clearAllCache = useCallback(async (): Promise<boolean> => {
    try {
      await deleteStoredMusics(getCacheStats().cachedSongs);
      setCacheStatus({});
      saveCacheStatus({});

      return true;
    } catch (error) {
      console.error("Error clearing cache:", error);
      return false;
    }
  }, [getCacheStats, saveCacheStatus]);

  const cacheAllSongs = useCallback(async (): Promise<{ success: number; failed: number }> => {
    if (savingAll.get()) return { success: 0, failed: 0 };
    setIsLoading(true);
    let success = 0;
    let failed = 0;

    const songsToCache = songs.filter((song) => canCache(song) && !isSongCached(song.id));

    for (const [done, song] of songsToCache.entries()) {
      savingAll.set({ done, total: songsToCache.length });
      const result = await cacheSong(song);
      if (result) {
        success++;
      } else {
        failed++;
      }
    }

    savingAll.set(null);
    setIsLoading(false);

    return { success, failed };
  }, [songs, cacheSong, isSongCached]);

  return {
    cacheStatus,
    isLoading,
    isCaching,
    cacheSong,
    removeCachedSong,
    isSongCached,
    getCacheStats,
    formatSize,
    clearAllCache,
    cacheAllSongs,
    loadCacheStatus,
  };
};
