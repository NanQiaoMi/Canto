"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EngravedDisc } from "@/components/paper/EngravedDisc";
import { SideSheet, Word, formatArtist, sheetStyles } from "@/components/paper/SideSheet";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import { usePlaybackControls } from "@/hooks/usePlaybackControls";
import { useKnownCovers } from "@/hooks/useMissingCovers";
import { useQueueStore } from "@/store/queueStore";
import { usePanelStore } from "@/store/panelStore";
import { useOfflineDownloadStore } from "@/store/useOfflineDownloadStore";
import { Song } from "@/types/song";
import { formatTime } from "@/utils/formatTime";
import { DEFAULT_COVER_SRC } from "@/components/shared/ui/CoverImage";
import type { VirtualListHandle } from "@/components/shared/Glass/VirtualList";
import { clearQueueWithUndo, removeFromQueueWithUndo } from "@/store/actions/undoActions";
import { QueueList, type QueueEntry } from "./QueueList";
import { EmptyArt } from "@/components/paper/EmptyArt";
import styles from "./QueuePanel.module.css";

interface QueuePanelProps {
  isOpen: boolean;
  onClose: () => void;
}

function PlayWord() {
  const { isPlaying, toggle } = usePlaybackControls();
  return <Word onClick={toggle}>{isPlaying ? "暂停" : "播放"}</Word>;
}

export const QueuePanel: React.FC<QueuePanelProps> = ({ isOpen, onClose }) => {
  const queue = useKnownCovers(useQueueStore((state) => state.queue));
  const currentIndex = useQueueStore((state) => state.currentIndex);
  const reorderQueue = useQueueStore((state) => state.reorderQueue);
  const moveToNext = useQueueStore((state) => state.moveToNext);
  const queueLength = useQueueStore((state) => state.queue.length);
  const moveToLast = useCallback(
    (index: number) => reorderQueue(index, queueLength - 1),
    [reorderQueue, queueLength]
  );
  const currentSong = usePlayerStore((state) => state.currentSong);
  const playSong = useAudioStore((state) => state.playSong);
  const setQueue = useQueueStore((state) => state.setQueue);
  const setCurrentIndex = useQueueStore((state) => state.setCurrentIndex);
  const openPanel = usePanelStore((state) => state.openPanel);
  const offlineRecords = useOfflineDownloadStore((state) => state.offlineRecords);
  const loadOfflineRecords = useOfflineDownloadStore((state) => state.loadOfflineRecords);

  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const listRef = useRef<VirtualListHandle>(null);

  useEffect(() => {
    if (isOpen) loadOfflineRecords();
  }, [isOpen, loadOfflineRecords]);

  const handlePlayOfflineLibrary = () => {
    if (offlineRecords.length === 0) return;
    const offlineSongs: Song[] = offlineRecords.map((r) => ({
      id: r.songId,
      title: r.title || "离线曲目",
      artist: r.artist || "未知歌手",
      album: r.album || "离线母带",
      duration: r.duration || 240,
      cover: r.cover || DEFAULT_COVER_SRC,
      lyrics: r.lyrics,
      translationLyrics: r.translationLyrics,
      source: r.source || "offline",
      audioUrl: `offline://${r.songId}`,
      format: (r as { format?: string }).format,
    }));
    setQueue(offlineSongs);
    playSong(offlineSongs[0]);
  };

  /** 正在放的那首在列表里的位置；不在列表里（单独点播的歌）就是 -1 */
  const nowIndex = useMemo(() => {
    if (!currentSong || queue[currentIndex]?.id === currentSong.id) return currentIndex;
    return queue.findIndex((song) => song.id === currentSong.id);
  }, [currentSong, currentIndex, queue]);
  const nowSong = queue[nowIndex] ?? currentSong;

  const keyword = searchQuery.trim().toLowerCase();
  // 正在放的已经在上面的色块里，列表里不再重复；筛选时才一起找
  const rows = useMemo<QueueEntry[]>(() => {
    const seen = new Map<string, number>();
    const all = queue.map((song, originalIndex) => {
      const nth = seen.get(song.id) ?? 0;
      seen.set(song.id, nth + 1);
      return { key: `${song.id}-${nth}`, song, originalIndex };
    });
    if (!keyword) return all.filter((item) => item.originalIndex !== nowIndex);
    return all.filter(({ song }) =>
      [song.title, song.artist, song.album].some((text) => text?.toLowerCase().includes(keyword))
    );
  }, [queue, keyword, nowIndex]);

  /** 打开时停在接下来那首；前面放过的往上滚就能看到 */
  const nextRow = keyword
    ? 0
    : Math.max(
        0,
        rows.findIndex((item) => item.originalIndex > nowIndex)
      );

  const totalDurationText = useMemo(
    () => formatTime(queue.reduce((total, song) => total + (song.duration || 0), 0)),
    [queue]
  );

  const handlePlay = useCallback(
    (index: number) => {
      const song = queue[index];
      if (!song) return;
      playSong(song);
      setCurrentIndex(index);
    },
    [queue, playSong, setCurrentIndex]
  );

  const nextRowRef = useRef(nextRow);
  useEffect(() => {
    nextRowRef.current = nextRow;
  }, [nextRow]);
  // 换歌或筛选时重新对位；拖动排序和移除不能让列表跳走
  useEffect(() => {
    if (isOpen) listRef.current?.scrollToIndex(nextRowRef.current, { align: "start" });
  }, [isOpen, currentSong?.id, keyword]);

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={onClose}
      title="接着放"
      actions={
        queue.length > 0 && (
          <>
            <Word
              aria-pressed={isSearchOpen}
              onClick={() => {
                setIsSearchOpen(!isSearchOpen);
                setSearchQuery("");
              }}
            >
              筛选
            </Word>
            <Word onClick={clearQueueWithUndo}>清空</Word>
          </>
        )
      }
    >
      <div className={sheetStyles.sub}>
        <span className="tabular-nums">
          {queue.length} 首，共 {totalDurationText}
          {rows.length > 1 && <span className={styles.hint}>，长按能挪位置</span>}
        </span>
        <span className={sheetStyles.acts}>
          {offlineRecords.length > 0 && (
            <Word title="换成全部离线歌曲并开始播放" onClick={handlePlayOfflineLibrary}>
              放离线的 {offlineRecords.length} 首
            </Word>
          )}
          <Word
            onClick={() => {
              onClose();
              openPanel("shelf3D");
            }}
          >
            唱片架
          </Word>
        </span>
      </div>
      {isSearchOpen && (
        <input
          type="text"
          autoFocus
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder="歌名、歌手或专辑"
          aria-label="筛选接着放的歌"
          className={`${sheetStyles.field} mt-3`}
        />
      )}

      <div className={`${sheetStyles.body} mt-[22px]`}>
        {nowSong && !keyword && (
          <div
            className={sheetStyles.now}
            data-queue-index={nowIndex >= 0 ? nowIndex : undefined}
            aria-current="true"
          >
            <EngravedDisc song={nowSong} className={styles.disc} />
            <div className="min-w-0">
              <b className={sheetStyles.big}>{nowSong.title}</b>
              <div className="mt-1.5">{formatArtist(nowSong.artist)}</div>
              <div className={`${sheetStyles.acts} mt-3`}>
                <PlayWord />
                {nowIndex >= 0 && queue.length > 0 && (
                  <Word
                    aria-label={`移除 ${nowSong.title}`}
                    onClick={() => removeFromQueueWithUndo(nowIndex)}
                  >
                    移除
                  </Word>
                )}
              </div>
            </div>
          </div>
        )}

        {rows.length === 0 ? (
          <div className={styles.empty}>
            <EmptyArt kind={keyword ? "lens" : "record"} />
            <b className={sheetStyles.big}>
              {keyword
                ? `没有「${searchQuery.trim()}」`
                : queue.length === 0
                  ? "还没有要放的歌"
                  : "后面没有了"}
            </b>
            <p className="mt-2 text-soft">
              {keyword ? "换个歌名或歌手试试。" : "在曲库或搜索里点一首，会从那里接着放。"}
            </p>
          </div>
        ) : (
          <QueueList
            rows={rows}
            nowIndex={nowIndex}
            initialIndex={nextRow}
            handleRef={listRef}
            canReorder={!keyword && rows.length > 1}
            onPlay={handlePlay}
            onRemove={removeFromQueueWithUndo}
            onMoveNext={moveToNext}
            onMoveLast={moveToLast}
            onReorder={reorderQueue}
          />
        )}
      </div>
    </SideSheet>
  );
};
