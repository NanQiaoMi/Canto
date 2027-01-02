"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";
import { useIntegratedAudioPipeline } from "@/lib/audio/useIntegratedAudioPipeline";
import { loadAccountTracks } from "@/store/actions/playlistImportActions";
import { toast } from "@/store/actions/uiActions";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import { useQueueStore } from "@/store/queueStore";
import type { PlatformType } from "@/store/userAccountStore";
import type { Song } from "@/types/song";
import type { ShelfRecordItem } from "./shelfSections";

const NO_SONGS: Song[] = [];

function shuffle(songs: Song[]): Song[] {
  const next = [...songs];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

/** 唱片架的播放：整张放、从某一首放、随机、加到最后；平台歌单的曲目打开时才取 */
export function useShelfPlayback(openItem: ShelfRecordItem | null, browseSongs: Song[]) {
  const currentSong = usePlayerStore((state) => state.currentSong);
  const isAudioPlaying = usePlaybackClock((state) => state.isPlaying);
  const togglePlay = useAudioStore((state) => state.togglePlaybackIntent);
  const queue = useQueueStore((state) => state.queue);
  const setQueue = useQueueStore((state) => state.setQueue);
  const addToQueue = useQueueStore((state) => state.addToQueue);
  const { playTrackWithPipeline } = useIntegratedAudioPipeline();
  const [cloudTracks, setCloudTracks] = useState<Record<string, Song[] | "error">>({});
  /** 现在这首是从哪一张放起来的：同一首歌可能在好几张里 */
  const [playedId, setPlayedId] = useState<string | null>(null);

  const keyOf = (item: ShelfRecordItem) => `${item.cloudSource}:${item.cloudId}`;
  const loaded = openItem?.cloudId ? cloudTracks[keyOf(openItem)] : openItem?.songs;
  const songs = Array.isArray(loaded) ? loaded : NO_SONGS;
  const status: "ready" | "loading" | "error" =
    loaded === "error" ? "error" : loaded || !openItem ? "ready" : "loading";

  const load = useCallback(async (item: ShelfRecordItem): Promise<Song[] | null> => {
    const key = keyOf(item);
    try {
      const tracks = await loadAccountTracks({
        id: item.cloudId!,
        source: (item.cloudSource ?? "netease") as PlatformType,
      });
      setCloudTracks((old) => ({ ...old, [key]: tracks }));
      return tracks;
    } catch {
      setCloudTracks((old) => ({ ...old, [key]: "error" }));
      return null;
    }
  }, []);

  // 停稳了再取，一路按方向键翻过去的不取
  const waiting = status === "loading" ? openItem : null;
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => void load(waiting), 250);
    return () => clearTimeout(timer);
  }, [waiting, load]);

  const start = (item: ShelfRecordItem, next: Song[], first: Song) => {
    setPlayedId(item.id);
    setQueue(next);
    void playTrackWithPipeline(first);
  };

  const holdsCurrent = Boolean(openItem && songs.some(({ id }) => id === currentSong?.id));
  // 关掉架子再打开就不记得从哪张放的了，看「接着放」是不是正好这一张
  const isQueued = useMemo(
    () =>
      playedId === null &&
      queue.length === songs.length &&
      queue.every(({ id }, index) => id === songs[index].id),
    [playedId, queue, songs]
  );
  const isLoaded =
    holdsCurrent && (Boolean(openItem?.song) || playedId === openItem?.id || isQueued);

  const play = async () => {
    if (!openItem) return;
    if (isLoaded) return togglePlay();
    // 单曲接着放同一类里的其他歌
    if (openItem.song) return start(openItem, browseSongs, openItem.song);
    const next = openItem.cloudId && !Array.isArray(loaded) ? await load(openItem) : songs;
    if (next?.length) start(openItem, next, next[0]);
    else if (next) toast.error("这张歌单里没有歌");
  };

  return {
    songs,
    status,
    currentSongId: currentSong?.id,
    isSpinning: isAudioPlaying && holdsCurrent,
    isLoaded,
    isPlaying: isAudioPlaying && isLoaded,
    play,
    playSong: (song: Song) => {
      if (openItem) start(openItem, openItem.song ? browseSongs : songs, song);
    },
    playShuffled: () => {
      const next = shuffle(songs);
      if (openItem && next.length) start(openItem, next, next[0]);
    },
    enqueue: () => {
      songs.forEach((song) => addToQueue(song));
      toast.success(`${songs.length} 首歌加到了「接着放」最后`);
    },
    retry: () => {
      if (!openItem?.cloudId) return;
      const key = keyOf(openItem);
      setCloudTracks(({ [key]: _failed, ...rest }) => rest);
    },
  };
}
