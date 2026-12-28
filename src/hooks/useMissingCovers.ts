import { useEffect, useMemo, useRef } from "react";
import { getCoverFromCache, saveCoverToCache } from "@/services/coverCache";
import { getStoredMusic } from "@/services/localMusicStorage";
import { multiSourceResolver } from "@/services/MultiSourceResolver";
import { usePlayerStore } from "@/store/playerStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useQueueStore } from "@/store/queueStore";
import { useOfflineDownloadStore } from "@/store/useOfflineDownloadStore";
import type { Song } from "@/types/song";

export const hasCover = (cover: string | undefined): cover is string =>
  Boolean(cover) && !cover!.includes("default-cover");

/** 存下来的播放列表不带封面：先从曲库和离线记录里借 */
export function useKnownCovers<T extends { id: string; cover?: string }>(list: T[]): T[] {
  const songs = usePlaylistStore((state) => state.songs);
  const offlineRecords = useOfflineDownloadStore((state) => state.offlineRecords);

  return useMemo(() => {
    if (list.every((song) => hasCover(song.cover))) return list;
    const known = new Map<string, string>();
    for (const { songId, cover } of offlineRecords) {
      if (hasCover(cover)) known.set(String(songId), cover);
    }
    for (const { id, cover } of songs) if (hasCover(cover)) known.set(String(id), cover);
    return list.map((song) =>
      hasCover(song.cover) || !known.has(String(song.id))
        ? song
        : { ...song, cover: known.get(String(song.id)) }
    );
  }, [list, songs, offlineRecords]);
}

async function findCover(song: Song): Promise<string | null> {
  const cached = await getCoverFromCache(song.id);
  if (cached) return cached;
  try {
    const stored = await getStoredMusic(song.id);
    if (stored?.coverData) {
      saveCoverToCache(song.id, stored.coverData, stored.coverData).catch(() => {});
      return stored.coverData;
    }
  } catch {
    // 本地没有就继续找线上的
  }
  if (!song.title) return null;
  try {
    const online = await multiSourceResolver.fetchOnlineCover({
      id: String(song.id || ""),
      title: song.title,
      artist: song.artist,
      source: song.source,
    });
    if (online) saveCoverToCache(song.id, online, online).catch(() => {});
    return online ?? null;
  } catch {
    return null;
  }
}

/** 给屏幕上缺封面的歌补封面：缓存 → 本地音频 → 线上。静止 800ms 后才做，不抢切歌的帧。 */
export function useMissingCovers(visible: Song[]): void {
  const updatePlaylistSong = usePlaylistStore((state) => state.updateSong);
  const updateQueueSong = useQueueStore((state) => state.updateSong);
  const currentSongId = usePlayerStore((state) => state.currentSong?.id);
  const currentSongIdRef = useRef(currentSongId);
  const updateCurrentSongCover = usePlayerStore((state) => state.updateCurrentSongCover);
  const checkedIds = useRef(new Set<string>());

  useEffect(() => {
    currentSongIdRef.current = currentSongId;
  }, [currentSongId]);

  useEffect(() => {
    const missing = visible.filter(
      (song) => !hasCover(song.cover) && !checkedIds.current.has(song.id)
    );
    if (missing.length === 0) return;
    const timer = setTimeout(() => {
      missing.forEach(async (song) => {
        checkedIds.current.add(song.id);
        const cover = await findCover(song);
        if (!cover) return;
        updatePlaylistSong(song.id, { cover });
        updateQueueSong(song.id, { cover });
        // 播放条和专色看的是正在播的这首；找封面期间可能已经切歌
        if (currentSongIdRef.current === song.id) updateCurrentSongCover(cover);
      });
    }, 800);
    return () => clearTimeout(timer);
  }, [visible, updatePlaylistSong, updateQueueSong, updateCurrentSongCover]);
}
