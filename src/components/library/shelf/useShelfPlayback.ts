"use client";

import { useCallback, useEffect, useState } from "react";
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
  const setQueue = useQueueStore((state) => state.setQueue);
  const addToQueue = useQueueStore((state) => state.addToQueue);
  const { playTrackWithPipeline } = useIntegratedAudioPipeline();
  const [cloudTracks, setCloudTracks] = useState<Record<string, Song[] | "error">>({});
  /** 现在这首是从哪一张放起来的：同一首歌可能在好几张里 */
  const [playedId, setPlayedId] = useState<string | null>(null);

  const keyOf = (item: ShelfRecordItem) => `${item.cloudSource}:${item.cloudId}`;
  const loaded = openItem?.cloudId ? cloudTracks[keyOf(openItem)] : openItem?.songs;
  const songs = Array.isArray(loaded) ? loaded : [];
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

  const start = (item: ShelfRecordItem, queue: Song[], first: Song) => {
    setPlayedId(item.id);
    setQueue(queue);
    void playTrackWithPipeline(first);
  };

  const holdsCurrent = Boolean(openItem && songs.some(({ id }) => id === currentSong?.id));
  const isLoaded = holdsCurrent && (Boolean(openItem?.song) || playedId === openItem?.id);

  const play = async () => {
    if (!openItem) return;
    if (isLoaded) return togglePlay();
    // 单曲接着放同一类里的其他歌
    if (openItem.song) return start(openItem, browseSongs, openItem.song);
    const queue = openItem.cloudId && !Array.isArray(loaded) ? await load(openItem) : songs;
    if (queue?.length) start(openItem, queue, queue[0]);
    else if (queue) toast.error("这张歌单里没有歌");
  };

  return {
    songs,
    status,
    currentSongId: currentSong?.id,
    isSpinning: isAudioPlaying && holdsCurrent,
    isPlaying: isAudioPlaying && isLoaded,
    play,
    playSong: (song: Song) => {
      if (openItem) start(openItem, openItem.song ? browseSongs : songs, song);
    },
    playShuffled: () => {
      const queue = shuffle(songs);
      if (openItem && queue.length) start(openItem, queue, queue[0]);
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
