"use client";

import { useEffect } from "react";
import { getStoredMusic } from "@/services/localMusicStorage";
import {
  commitCurrentSongCover,
  commitCurrentSongLyrics,
  getCurrentPlayerSong,
  getPlaybackPhase,
} from "@/store/actions/playbackEngineActions";
import { usePlaybackRuntimeStore } from "@/store/playbackRuntimeStore";
import { usePlayerStore } from "@/store/playerStore";
import type { Song } from "@/types/song";

interface LocalSongDetails {
  lyrics?: string;
  cover?: string;
}

const CACHE_LIMIT = 20;

/** 本地导入歌曲在曲库里的 id；不是本地歌曲返回 null */
function getStoredSongId(song: Song): string | null {
  const url = song.audioUrl ?? "";
  if (/^(stored|local):\/\//.test(url)) return url.replace(/^(stored|local):\/\//, "");
  return song.source === "local" && song.id ? String(song.id) : null;
}

const isMissingCover = (song: Song) => !song.cover || song.cover.includes("default-cover");

/**
 * 当前歌曲写入 localStorage 时会去掉歌词和大封面（省配额），刷新后要从本地曲库取回，
 * 否则播放页会误报「暂无歌词」。只读曲库，不改任何持久化格式。
 */
export function useRestoreLocalSongDetails(): void {
  useEffect(() => {
    let disposed = false;
    let loadingId: string | null = null;
    // 曲库记录带整份音频，读一次就记住需要的两项，避免反复读大文件
    const cache = new Map<string, LocalSongDetails>();

    const apply = (id: string, details: LocalSongDetails) => {
      const currentSong = getCurrentPlayerSong();
      if (!currentSong || getStoredSongId(currentSong) !== id) return;
      if (details.lyrics && !currentSong.lyrics) commitCurrentSongLyrics(details.lyrics);
      if (details.cover && isMissingCover(currentSong)) commitCurrentSongCover(details.cover);
    };

    const check = () => {
      const song = getCurrentPlayerSong();
      if (!song || (song.lyrics && !isMissingCover(song))) return;
      const id = getStoredSongId(song);
      if (!id || loadingId === id) return;
      // 正在加载音频时不动 currentSong，避免打断加载；开始播放后会再检查一次
      const phase = getPlaybackPhase();
      if (phase === "loading" || phase === "buffering") return;

      const cached = cache.get(id);
      if (cached) {
        apply(id, cached);
        return;
      }

      loadingId = id;
      getStoredMusic(id)
        .then((stored) => ({ lyrics: stored?.lyrics, cover: stored?.coverData }))
        .catch((): LocalSongDetails => ({}))
        .then((details) => {
          if (cache.size >= CACHE_LIMIT) {
            const oldest = cache.keys().next().value;
            if (oldest !== undefined) cache.delete(oldest);
          }
          cache.set(id, details);
          if (loadingId === id) loadingId = null;
          if (!disposed) check();
        });
    };

    check();
    const unsubscribeSong = usePlayerStore.subscribe((state, prev) => {
      if (state.currentSong !== prev.currentSong) check();
    });
    const unsubscribePhase = usePlaybackRuntimeStore.subscribe((state, prev) => {
      if (state.phase !== prev.phase) check();
    });
    return () => {
      disposed = true;
      unsubscribeSong();
      unsubscribePhase();
    };
  }, []);
}
