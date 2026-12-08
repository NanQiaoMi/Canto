/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ListMusic,
  Box,
  X,
  Play,
  Trash2,
  Volume2,
  Search,
  CornerDownRight,
  Download,
} from "lucide-react";
import { Button, surfaceClassName } from "@/components/ui/base";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";
import { useQueueStore } from "@/store/queueStore";
import { usePanelStore } from "@/store/panelStore";
import { useOfflineDownloadStore } from "@/store/useOfflineDownloadStore";
import { Song } from "@/types/song";
import { formatTime } from "@/utils/formatTime";
import { CoverImage, DEFAULT_COVER_SRC } from "@/components/shared/ui/CoverImage";
import { VirtualList, type VirtualListHandle } from "@/components/shared/Glass/VirtualList";
import { featureFlags } from "@/lib/perf/featureFlags";

// Row = 44px cover + py-2.5 (20px) + 1px borders == 66px; + 6px gap == itemHeight (S4-5).
const QUEUE_ROW_CONTENT_HEIGHT = 66;
const QUEUE_ROW_HEIGHT = 72;

const DRAWER_SPRING = {
  type: "spring" as const,
  stiffness: 380,
  damping: 34,
  mass: 0.85,
};

const ROW_CLASS =
  "group relative flex items-center gap-3 px-3 rounded-card cursor-pointer transition-all border";
const ROW_CURRENT_CLASS =
  "bg-white/[0.10] border-line-strong shadow-raise text-fg before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-success";
const ROW_IDLE_CLASS =
  "bg-surface-content/60 hover:bg-white/[0.06] border-transparent hover:border-line-strong text-fg-secondary hover:text-fg";

interface QueuePanelProps {
  isOpen: boolean;
  onClose: () => void;
}

interface QueueEntry {
  song: Song;
  originalIndex: number;
}

interface QueueRowProps {
  song: Song;
  index: number;
  isCurrent: boolean;
  isPlaying: boolean;
  onPlay: (index: number) => void;
  onRemove: (index: number) => void;
  onMoveNext: (index: number) => void;
}

/** One queue row: memoized so scrolling only renders rows entering the window. */
const QueueRow = memo(function QueueRow({
  song,
  index,
  isCurrent,
  isPlaying,
  onPlay,
  onRemove,
  onMoveNext,
}: QueueRowProps) {
  return (
    <div
      data-queue-index={index}
      aria-current={isCurrent ? "true" : undefined}
      onClick={() => onPlay(index)}
      style={{ height: QUEUE_ROW_CONTENT_HEIGHT }}
      className={[ROW_CLASS, isCurrent ? ROW_CURRENT_CLASS : ROW_IDLE_CLASS].join(" ")}
    >
      {/* Playing State / Index */}
      <div className="w-6 shrink-0 flex items-center justify-center">
        {isCurrent ? (
          <Volume2
            className={isPlaying ? "w-4 h-4 text-success" : "w-4 h-4 text-fg-secondary"}
            aria-label={isPlaying ? "正在播放" : "已暂停"}
          />
        ) : (
          <>
            <span className="text-caption font-mono text-fg-tertiary group-hover:hidden">
              {index + 1}
            </span>
            <Play className="w-3.5 h-3.5 text-fg hidden group-hover:block" />
          </>
        )}
      </div>

      {/* Album Art Cover */}
      <div className="relative w-11 h-11 rounded-control overflow-hidden bg-surface-base shrink-0 border border-line">
        <CoverImage
          src={song.cover?.trim()}
          alt={song.title}
          size="sm"
          sizes="44px"
          className="object-cover"
        />
      </div>

      {/* Track Title & Artist Metadata */}
      <div className="flex-1 min-w-0 pr-1">
        <div className="flex items-center gap-1.5">
          <span
            className={
              isCurrent
                ? "text-body font-semibold truncate text-fg"
                : "text-body font-medium truncate text-fg-secondary group-hover:text-fg"
            }
          >
            {song.title}
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-caption text-fg-tertiary truncate mt-0.5">
          <span className="truncate">{song.artist}</span>
          {song.album && (
            <>
              <span className="opacity-50">·</span>
              <span className="truncate">{song.album}</span>
            </>
          )}
        </div>
      </div>

      {/* Duration & Hover Quick Actions */}
      <div className="shrink-0 flex items-center gap-1">
        <span className="text-[11px] font-mono text-fg-tertiary group-hover:text-fg-secondary transition-colors">
          {formatTime(song.duration || 0)}
        </span>

        {/* Play Next (Insert Next) Button */}
        {!isCurrent && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onMoveNext(index);
            }}
            className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 w-6 h-6 rounded-control hover:bg-white/[0.08] text-fg-secondary hover:text-fg flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60"
            title="下一首播放"
            aria-label="下一首播放"
          >
            <CornerDownRight className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Remove Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove(index);
          }}
          className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 w-6 h-6 rounded-control hover:bg-white/[0.08] text-fg-tertiary hover:text-danger flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60"
          title="移出队列"
          aria-label="移出队列"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
});
QueueRow.displayName = "QueueRow";

export const QueuePanel: React.FC<QueuePanelProps> = ({ isOpen, onClose }) => {
  const queue = useQueueStore((state) => state.queue);
  const currentIndex = useQueueStore((state) => state.currentIndex);
  const removeFromQueue = useQueueStore((state) => state.removeFromQueue);
  const clearQueue = useQueueStore((state) => state.clearQueue);
  const moveToNext = useQueueStore((state) => state.moveToNext);
  const currentSong = usePlayerStore((state) => state.currentSong);
  const playSong = useAudioStore((state) => state.playSong);
  const setQueue = useQueueStore((state) => state.setQueue);
  const setCurrentIndex = useQueueStore((state) => state.setCurrentIndex);
  const isPlaying = usePlaybackClock((state) => state.isPlaying);
  const openPanel = usePanelStore((state) => state.openPanel);
  const offlineRecords = useOfflineDownloadStore((state) => state.offlineRecords);
  const loadOfflineRecords = useOfflineDownloadStore((state) => state.loadOfflineRecords);

  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const listRef = useRef<VirtualListHandle>(null);

  // Sync offline records
  useEffect(() => {
    if (isOpen) {
      loadOfflineRecords();
    }
  }, [isOpen, loadOfflineRecords]);

  const handlePlayOfflineLibrary = () => {
    if (!offlineRecords || offlineRecords.length === 0) return;
    const offlineSongs: Song[] = offlineRecords.map((r) => ({
      id: r.songId,
      title: r.title || "离线曲目",
      artist: r.artist || "未知歌手",
      album: r.album || "离线母带",
      duration: r.duration || 240,
      cover: r.cover || DEFAULT_COVER_SRC,
      lyrics: r.lyrics,
      translationLyrics: r.translationLyrics,
      source: (r.source as any) || "offline",
      audioUrl: `offline://${r.songId}`,
      format: (r as any).format || "mp3",
    }));
    setQueue(offlineSongs);
    playSong(offlineSongs[0]);
  };

  // Global ESC key listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        e.preventDefault();
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
      return () => window.removeEventListener("keydown", handleKeyDown);
    }
  }, [isOpen, onClose]);

  // Filtered queue items
  const filteredQueue = useMemo<QueueEntry[]>(() => {
    if (!searchQuery.trim()) {
      return queue.map((song, index) => ({ song, originalIndex: index }));
    }
    const q = searchQuery.toLowerCase();
    return queue
      .map((song, index) => ({ song, originalIndex: index }))
      .filter(
        ({ song }) =>
          song.title.toLowerCase().includes(q) ||
          song.artist.toLowerCase().includes(q) ||
          (song.album && song.album.toLowerCase().includes(q))
      );
  }, [queue, searchQuery]);

  const playbackQueueIndex = useMemo(() => {
    if (!currentSong) return currentIndex;
    if (queue[currentIndex]?.id === currentSong.id) return currentIndex;
    const matchingIndex = queue.findIndex((song) => song.id === currentSong.id);
    return matchingIndex >= 0 ? matchingIndex : currentIndex;
  }, [currentSong, currentIndex, queue]);

  // Position of the playing song inside the (possibly filtered) list; -1 when hidden.
  const playbackFilteredIndex = useMemo(
    () => filteredQueue.findIndex((item) => item.originalIndex === playbackQueueIndex),
    [filteredQueue, playbackQueueIndex]
  );

  // Total duration calculation
  const totalDurationText = useMemo(() => {
    const totalSecs = queue.reduce((acc, song) => acc + (song.duration || 0), 0);
    return formatTime(totalSecs);
  }, [queue]);

  const handleTrackClick = useCallback(
    (originalIndex: number) => {
      const song = queue[originalIndex];
      if (!song) return;
      playSong(song);
      setCurrentIndex(originalIndex);
    },
    [queue, playSong, setCurrentIndex]
  );

  const handleRemove = useCallback((index: number) => removeFromQueue(index), [removeFromQueue]);
  const handleMoveNext = useCallback((index: number) => moveToNext(index), [moveToNext]);

  // Reveal the playing song when the drawer opens or the current index changes.
  useEffect(() => {
    if (!isOpen || playbackFilteredIndex < 0) return;
    listRef.current?.scrollToIndex(playbackFilteredIndex, { align: "center", smooth: true });
  }, [isOpen, playbackFilteredIndex]);

  const handleOpen3DShelf = () => {
    onClose();
    openPanel("shelf3D");
  };

  const renderQueueRow = useCallback(
    (item: QueueEntry) => (
      <QueueRow
        song={item.song}
        index={item.originalIndex}
        isCurrent={playbackQueueIndex === item.originalIndex}
        isPlaying={isPlaying}
        onPlay={handleTrackClick}
        onRemove={handleRemove}
        onMoveNext={handleMoveNext}
      />
    ),
    [playbackQueueIndex, isPlaying, handleTrackClick, handleRemove, handleMoveNext]
  );

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[200] flex justify-end pointer-events-auto select-none">
        {/* Backdrop (Click to dismiss) */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="absolute inset-0 bg-black/60"
        />

        {/* Float Drawer */}
        <motion.aside
          role="dialog"
          aria-modal="true"
          aria-label="播放队列"
          initial={{ x: "100%", opacity: 0.85 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: "100%", opacity: 0 }}
          transition={DRAWER_SPRING}
          className={`${surfaceClassName("float")} relative z-10 w-full md:w-[440px] max-w-full h-full rounded-r-none border-r-0 flex flex-col overflow-hidden text-fg`}
        >
          {/* Header */}
          <div className="px-5 pt-5 pb-4 border-b border-line bg-gradient-to-b from-white/[0.04] to-transparent backdrop-blur-glass shrink-0">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-title font-semibold text-fg">播放队列</h2>
                  <span className="px-2 py-0.5 rounded-control text-caption font-mono text-info bg-sky-500/12 border border-sky-400/25">
                    {queue.length} 首
                  </span>
                </div>
                <p className="text-caption text-fg-tertiary font-mono mt-0.5">
                  总时长 {totalDurationText}
                </p>
              </div>

              {/* Right: Offline Button + 3D Shelf Button + Action Icons */}
              <div className="flex items-center gap-1.5 shrink-0">
                {offlineRecords.length > 0 && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handlePlayOfflineLibrary}
                    icon={<Download className="w-3.5 h-3.5" />}
                    title="一键载入并播放所有离线缓存歌曲"
                  >
                    <span className="hidden sm:inline">离线</span>
                    <span className="font-mono text-success">{offlineRecords.length}</span>
                  </Button>
                )}

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleOpen3DShelf}
                  icon={<Box className="w-3.5 h-3.5" />}
                  title="进入全屏 Mineradio 3D 空间唱片架"
                >
                  <span className="hidden sm:inline">3D 唱片架</span>
                </Button>

                <button
                  type="button"
                  onClick={() => setIsSearchOpen((prev) => !prev)}
                  aria-label="过滤队列曲目"
                  aria-pressed={isSearchOpen}
                  className={`w-7 h-7 rounded-control flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                    isSearchOpen
                      ? "bg-emphasis text-emphasis-contrast"
                      : "text-fg-secondary hover:bg-white/[0.06] hover:text-fg"
                  }`}
                  title="过滤队列曲目"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>

                {queue.length > 0 && (
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={clearQueue}
                    aria-label="清空当前队列"
                    title="清空当前队列"
                    icon={<Trash2 className="w-3.5 h-3.5" />}
                    className="w-7 px-0"
                  />
                )}

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onClose}
                  aria-label="收起播放列表"
                  title="收起播放列表 (Esc / Q)"
                  icon={<X className="w-4 h-4" />}
                  className="w-7 px-0"
                />
              </div>
            </div>

            {/* In-Drawer Expandable Search Bar */}
            <AnimatePresence>
              {isSearchOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0, marginTop: 0 }}
                  animate={{ height: "auto", opacity: 1, marginTop: 12 }}
                  exit={{ height: 0, opacity: 0, marginTop: 0 }}
                  className="overflow-hidden"
                >
                  <div className="relative flex items-center">
                    <Search className="absolute left-3 w-3.5 h-3.5 text-fg-tertiary pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="在队列中搜索歌曲、歌手..."
                      aria-label="在队列中搜索歌曲或歌手"
                      className="w-full h-9 pl-9 pr-8 bg-surface-content border border-line rounded-control text-body text-fg placeholder:text-fg-tertiary focus:outline-none focus:border-emphasis/60 transition-colors"
                      autoFocus
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        aria-label="清空搜索"
                        className="absolute right-2 w-5 h-5 rounded-control hover:bg-white/[0.08] text-fg-tertiary hover:text-fg flex items-center justify-center text-caption"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Track List Content (virtualized) */}
          <div className="flex-1 min-h-0 flex flex-col">
            {filteredQueue.length === 0 ? (
              <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-8 text-center text-fg-tertiary">
                <div className="w-14 h-14 rounded-card bg-surface-content border border-line-strong shadow-raise backdrop-blur-glass flex items-center justify-center mb-4 text-info">
                  <ListMusic className="w-6 h-6" />
                </div>
                <p className="text-subhead font-medium text-fg-secondary">
                  {searchQuery ? "未找到匹配的歌曲" : "播放队列为空"}
                </p>
                <p className="text-caption text-fg-tertiary mt-1 max-w-[220px]">
                  {searchQuery ? "请尝试其他关键词过滤" : "在曲库或搜索中点击歌曲开始播放"}
                </p>
                {offlineRecords.length > 0 && (
                  <Button
                    variant="primary"
                    size="md"
                    onClick={handlePlayOfflineLibrary}
                    icon={<Download className="w-4 h-4" />}
                    className="mt-4"
                  >
                    载入并播放离线歌曲 ({offlineRecords.length} 首)
                  </Button>
                )}
              </div>
            ) : featureFlags.virtualListQueue ? (
              <VirtualList
                items={filteredQueue}
                itemHeight={QUEUE_ROW_HEIGHT}
                initialIndex={Math.max(0, playbackFilteredIndex)}
                handleRef={listRef}
                getItemKey={(item) => String(item.song.id) + "-" + item.originalIndex}
                className="flex-1 min-h-0 custom-scrollbar px-3 py-3"
                renderItem={renderQueueRow}
              />
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-3 space-y-1.5">
                {filteredQueue.map((item) => (
                  <React.Fragment key={String(item.song.id) + "-" + item.originalIndex}>
                    {renderQueueRow(item)}
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>

          {/* Footer Bar */}
          <div className="px-5 py-3 border-t border-line backdrop-blur-glass flex items-center justify-between text-caption text-fg-tertiary shrink-0">
            <div className="flex items-center gap-2">
              <kbd className="px-1.5 py-0.5 rounded-control bg-surface-content border border-line text-fg-secondary font-mono text-caption">
                Q
              </kbd>
              <span>唤出 / 收起</span>
              <span className="opacity-50">·</span>
              <kbd className="px-1.5 py-0.5 rounded-control bg-surface-content border border-line text-fg-secondary font-mono text-caption">
                ESC
              </kbd>
              <span>退出</span>
            </div>
            <button
              type="button"
              onClick={handleOpen3DShelf}
              className="text-info hover:text-fg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 rounded-control px-1.5 py-0.5"
            >
              全屏 3D 唱片架
            </button>
          </div>
        </motion.aside>
      </div>
    </AnimatePresence>
  );
};
