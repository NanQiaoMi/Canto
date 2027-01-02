"use client";

import React from "react";
import { albumBeside } from "@/lib/library/albumName";
import { SongRow, Word, formatArtist } from "@/components/paper/SideSheet";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import { useQueueStore } from "@/store/queueStore";
import { useUIStore } from "@/store/uiStore";
import { useOfflineDownloadStore } from "@/store/useOfflineDownloadStore";
import type { SongResult } from "@/types/aiAgent";
import type { Song } from "@/types/song";

export interface SongResultCardProps {
  result: SongResult;
  onPlay?: (song: Song) => void;
  onDownload?: (song: Song) => void;
}

const SOURCE_NAMES: Record<string, string> = {
  netease: "网易云",
  qq: "QQ音乐",
  kugou: "酷狗",
  kuwo: "酷我",
  bilibili: "B站",
  local: "本地",
};

function formatDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return "";
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

/** AI 找到的一首歌。点整行就播放 */
export const SongResultCard: React.FC<SongResultCardProps> = React.memo(
  ({ result, onPlay, onDownload }) => {
    const { song } = result;
    const isThisSong = usePlayerStore((state) => state.currentSong?.id === song.id);
    const isPlaying = usePlaybackClock((state) => state.isPlaying);
    const playSong = useAudioStore((state) => state.playSong);
    const addToQueue = useQueueStore((state) => state.addToQueue);
    const showToast = useUIStore((state) => state.showToast);
    const isOffline = useOfflineDownloadStore((state) =>
      typeof state.isSongOffline === "function" ? state.isSongOffline(song.id) : false
    );
    const status = useOfflineDownloadStore((state) => state.tasks[song.id]?.status);
    const addDownload = useOfflineDownloadStore((state) => state.addDownload);

    const isDownloading =
      status === "downloading" || status === "pending" || status === "transcoding";
    const isDownloaded = isOffline || status === "completed";
    const play = () => (onPlay ? onPlay(song) : playSong(song));

    return (
      <SongRow
        song={song}
        title={song.title}
        note={[
          result.isBestMatch && "最像的一首",
          formatArtist(song.artist),
          albumBeside(song),
          SOURCE_NAMES[song.source] || song.source || "网络",
          result.qualityLabel,
        ]
          .filter(Boolean)
          .join("，")}
        cover={song.cover}
        current={isThisSong}
        meta={formatDuration(song.duration)}
        onClick={play}
        tools={
          <>
            <Word onClick={play}>{isThisSong && isPlaying ? "正在放" : "播放"}</Word>
            <Word
              onClick={() => {
                addToQueue(song);
                showToast(`《${song.title}》加到「接着放」了`, "success");
              }}
            >
              接着放
            </Word>
            <Word
              disabled={isDownloading || isDownloaded}
              onClick={() => (onDownload ? onDownload(song) : addDownload(song, "lossless"))}
            >
              {isDownloaded ? "已下载" : isDownloading ? "下载中" : "下载"}
            </Word>
          </>
        }
      />
    );
  }
);

SongResultCard.displayName = "SongResultCard";
