"use client";

import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { motion, useMotionValue, useSpring, AnimatePresence } from "framer-motion";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { Play, Pause, Disc, Plus } from "lucide-react";
import { usePlaylistStore } from "@/store/playlistStore";
import { usePlayerStore } from "@/store/playerStore";
import { useQueueStore } from "@/store/queueStore";
import { useUIStore } from "@/store/uiStore";
import { useUiShellStore } from "@/store/uiShellStore";
import { useAudioStore } from "@/store/audioStore";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";
import { useOfflineDownloadStore } from "@/store/useOfflineDownloadStore";
import { getCoverFromCache, saveCoverToCache } from "@/services/coverCache";
import { multiSourceResolver } from "@/services/MultiSourceResolver";
import { getStoredMusic } from "@/services/localMusicStorage";
import { Song } from "@/types/song";
import Link from "next/link";

// Apple Vision Pro 顶级 Cover Flow 物理弹簧 (stiffness: 320, damping: 30, mass: 0.8)
const COVER_FLOW_SPRING = {
  type: "spring" as const,
  stiffness: 320,
  damping: 30,
  mass: 0.8,
  restDelta: 0.001,
};

const DEFAULT_COVER_SRC = "/default-cover.svg";
const SLEEVE_SIZE = 360;
const DISC_SIZE = 305;
const MAX_VISIBLE_HALF = 3; // 左右各显示 3 张，共 7 张黄金视野，大幅降低 3D 渲染开销

export const MusicCardStack: React.FC = () => {
  const songs = usePlaylistStore((state) => state.songs);
  const recentPlayed = usePlaylistStore((state) => state.recentPlayed);
  const setSelectedSong = usePlaylistStore((state) => state.setSelectedSong);
  const queue = useQueueStore((state) => state.queue);
  const offlineRecords = useOfflineDownloadStore((state) => state.offlineRecords);
  const currentSong = usePlayerStore((state) => state.currentSong);
  const isPlaying = usePlaybackClock((state) => state.isPlaying);
  const setIsPlaying = useAudioStore((state) => state.setIsPlaying);
  const playQueue = useAudioStore((state) => state.playQueue);
  const setCurrentView = useUiShellStore((state) => state.setCurrentView);
  const showToast = useUIStore((state) => state.showToast);
  const updatePlaylistSong = usePlaylistStore((state) => state.updateSong);
  const updateQueueSong = useQueueStore((state) => state.updateSong);

  const displaySongs: Song[] = useMemo(() => {
    const rawList =
      queue && queue.length > 0 ? queue : songs && songs.length > 0 ? songs : recentPlayed;
    const playlistCoverMap = new Map(songs.map((s) => [s.id, s.cover]));
    const offlineCoverMap = new Map(offlineRecords.map((r) => [String(r.songId), r.cover]));

    return rawList.map((song) => {
      let cover = song.cover;
      if (!cover || cover === DEFAULT_COVER_SRC || cover.includes("default-cover")) {
        if (
          playlistCoverMap.get(song.id) &&
          !playlistCoverMap.get(song.id)!.includes("default-cover")
        ) {
          cover = playlistCoverMap.get(song.id);
        } else if (
          offlineCoverMap.get(String(song.id)) &&
          !offlineCoverMap.get(String(song.id))!.includes("default-cover")
        ) {
          cover = offlineCoverMap.get(String(song.id));
        }
      }
      return cover && cover !== song.cover ? { ...song, cover } : song;
    });
  }, [queue, songs, recentPlayed, offlineRecords]);

  const [centerIndex, setCenterIndex] = useState(0);
  const [isCenterHovered, setIsCenterHovered] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const isWheelingRef = useRef(false);
  const prevSongIdRef = useRef<string | null>(null);
  const checkedCoverIdsRef = useRef<Set<string>>(new Set());
  const selectedSongTimerRef = useRef<NodeJS.Timeout | null>(null);

  // 纯硬件层 Framer Motion 物理弹簧（零 React 重渲染）
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const tiltSpringConfig = { stiffness: 350, damping: 32 };
  const smoothTiltX = useSpring(mouseY, tiltSpringConfig);
  const smoothTiltY = useSpring(mouseX, tiltSpringConfig);

  // 仅在真实切歌 (currentSong.id 变化) 或初次加载时将卡片自动聚焦到当前曲目
  useEffect(() => {
    if (!currentSong || displaySongs.length === 0) return;
    if (prevSongIdRef.current === currentSong.id) return;
    prevSongIdRef.current = currentSong.id;

    const foundIdx = displaySongs.findIndex((s) => s.id === currentSong.id);
    if (foundIdx >= 0) {
      // 聚焦到当前曲目属派生态同步，且已被 prevSongIdRef 去重，不会级联渲染
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCenterIndex(foundIdx);
    }
  }, [currentSong, displaySongs]);

  // 切换焦点专辑时防抖同步当前选中的歌曲（延迟 320ms，等切歌弹簧运动完全就绪后再触发背景色彩提取）
  useEffect(() => {
    if (selectedSongTimerRef.current) {
      clearTimeout(selectedSongTimerRef.current);
    }
    if (displaySongs.length > 0 && displaySongs[centerIndex]) {
      selectedSongTimerRef.current = setTimeout(() => {
        setSelectedSong(displaySongs[centerIndex]);
      }, 320);
    }
    return () => {
      if (selectedSongTimerRef.current) {
        clearTimeout(selectedSongTimerRef.current);
      }
    };
  }, [centerIndex, displaySongs, setSelectedSong]);

  // 计算当前可视的卡片列表
  const visibleCards = useMemo(() => {
    const total = displaySongs.length;
    if (total === 0) return [];

    const half =
      total <= 1 ? 0 : Math.min(MAX_VISIBLE_HALF, total >= 3 ? Math.floor((total - 1) / 2) : 1);
    const cards = [];

    for (let i = -half; i <= half; i++) {
      const targetIndex = centerIndex + i;
      const displayIndex = ((targetIndex % total) + total) % total;
      const song = displaySongs[displayIndex];

      if (song) {
        cards.push({
          ...song,
          displayIndex,
          offset: i,
        });
      }
    }

    return cards;
  }, [centerIndex, displaySongs]);

  // 针对当前可视区域内的未补全封面，在静止空闲时（800ms 防抖）异步后台提取，绝不在切歌动画过程中阻塞 UI
  useEffect(() => {
    const missingCoverCards = visibleCards.filter(
      (card) =>
        (!card.cover || card.cover === DEFAULT_COVER_SRC || card.cover.includes("default-cover")) &&
        !checkedCoverIdsRef.current.has(card.id)
    );

    if (missingCoverCards.length === 0) return;

    const timer = setTimeout(() => {
      missingCoverCards.forEach(async (card) => {
        checkedCoverIdsRef.current.add(card.id);

        // 1. 尝试从本地缓存 / IndexedDB 读取
        const cached = await getCoverFromCache(card.id);
        if (cached) {
          updatePlaylistSong(card.id, { cover: cached });
          updateQueueSong(card.id, { cover: cached });
          return;
        }

        // 2. 尝试从本地存储音频读取
        if (card.source === "local" || card.id) {
          try {
            const stored = await getStoredMusic(card.id);
            if (stored?.coverData) {
              updatePlaylistSong(card.id, { cover: stored.coverData });
              updateQueueSong(card.id, { cover: stored.coverData });
              saveCoverToCache(card.id, stored.coverData, stored.coverData).catch(() => {});
              return;
            }
          } catch {
            // 卡片交互失败不影响其余卡片
          }
        }

        // 3. 尝试全网多源嗅探高清封面
        if (card.title) {
          try {
            const onlineCover = await multiSourceResolver.fetchOnlineCover({
              id: String(card.id || ""),
              title: card.title,
              artist: card.artist,
              source: card.source,
            });
            if (onlineCover) {
              updatePlaylistSong(card.id, { cover: onlineCover });
              updateQueueSong(card.id, { cover: onlineCover });
              saveCoverToCache(card.id, onlineCover, onlineCover).catch(() => {});
            }
          } catch {
            // 卡片交互失败不影响其余卡片
          }
        }
      });
    }, 800);

    return () => clearTimeout(timer);
  }, [visibleCards, updatePlaylistSong, updateQueueSong]);

  const handlePrev = useCallback(() => {
    if (displaySongs.length <= 1) return;
    setCenterIndex((prev) => (prev - 1 + displaySongs.length) % displaySongs.length);
  }, [displaySongs.length]);

  const handleNext = useCallback(() => {
    if (displaySongs.length <= 1) return;
    setCenterIndex((prev) => (prev + 1) % displaySongs.length);
  }, [displaySongs.length]);

  const handlePlayCard = useCallback(
    (song: Song, _index: number) => {
      if (!song.audioUrl && song.id.startsWith("demo")) {
        showToast("这首示例歌曲没有音频文件，请先到数据管理页导入本地音乐。", "warning");
        return;
      }
      setSelectedSong(song);
      if (currentSong?.id === song.id && isPlaying) {
        setIsPlaying(false);
      } else {
        const targetQueue = displaySongs.length > 0 ? displaySongs : [song];
        const targetIdx = targetQueue.findIndex((s) => s.id === song.id);
        playQueue(targetQueue, targetIdx >= 0 ? targetIdx : _index);
      }
    },
    [currentSong?.id, isPlaying, setIsPlaying, setSelectedSong, displaySongs, playQueue, showToast]
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const centerX = rect.width / 2;
      const centerY = rect.height / 2;

      mouseX.set(((x - centerX) / centerX) * 7.5);
      mouseY.set(-((y - centerY) / centerY) * 7.5);
    },
    [mouseX, mouseY]
  );

  const handleMouseEnterCard = useCallback(() => {
    setIsCenterHovered(true);
  }, []);

  const handleMouseLeaveCard = useCallback(() => {
    setIsCenterHovered(false);
    mouseX.set(0);
    mouseY.set(0);
  }, [mouseX, mouseY]);

  // 滚轮横向轻拨连续切歌 (80ms 高敏平滑防抖)
  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      if (isWheelingRef.current) return;
      if (Math.abs(e.deltaX) > 12 || Math.abs(e.deltaY) > 12) {
        isWheelingRef.current = true;
        if (e.deltaX > 0 || e.deltaY > 0) {
          handleNext();
        } else {
          handlePrev();
        }
        setTimeout(() => {
          isWheelingRef.current = false;
        }, 80);
      }
    },
    [handleNext, handlePrev]
  );

  // 键盘快捷键 ← / → / Space
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA"
      ) {
        return;
      }

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        handlePrev();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        handleNext();
      } else if (e.key === " ") {
        e.preventDefault();
        const centerSong = displaySongs[centerIndex];
        if (centerSong) {
          handlePlayCard(centerSong, centerIndex);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [centerIndex, displaySongs, handleNext, handlePrev, handlePlayCard]);

  // 空曲库占位展示
  if (displaySongs.length === 0) {
    return (
      <div className="relative w-full h-full flex flex-col items-center justify-center select-none">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
          className="flex flex-col items-center text-center p-8 max-w-md"
        >
          <div className="w-20 h-20 rounded-full bg-surface-content border border-line flex items-center justify-center mb-6">
            <Disc className="w-9 h-9 text-fg-tertiary" />
          </div>
          <h2 className="text-heading font-semibold text-fg mb-2 tracking-tight">曲库暂无音乐</h2>
          <p className="text-body text-fg-secondary mb-6 leading-relaxed">
            导入本地音频文件或文件夹即可开始收听
          </p>
          <Link href="/data-manager">
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="px-5 py-2.5 rounded-control bg-fg text-surface-base text-body font-medium tracking-tight transition-opacity hover:opacity-90 flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>导入音乐</span>
            </motion.button>
          </Link>
        </motion.div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      className="relative w-full h-full flex items-center justify-center select-none overflow-visible"
      style={{ perspective: 1200 }}
    >
      <div
        className="relative flex items-center justify-center w-full"
        style={{
          height: SLEEVE_SIZE + 160,
          transformStyle: "preserve-3d",
        }}
      >
        <AnimatePresence initial={false}>
          {visibleCards.map((card) => {
            const isCenter = card.offset === 0;
            const absOffset = Math.abs(card.offset);
            const isPlayingThis = isCenter && isPlaying && currentSong?.id === card.id;

            // 黄金两翼展布参数：间距 195px, 侧转倾角 38°
            const x = card.offset * 195;
            const z = isCenter ? 50 : -absOffset * 110;
            const rotateY = isCenter ? 0 : card.offset < 0 ? 38 : -38;
            const scale = isCenter
              ? isCenterHovered
                ? 1.2
                : 1.18
              : Math.max(0.64, 0.82 - absOffset * 0.08);
            const opacity = isCenter ? 1 : Math.max(0.28, 0.72 - absOffset * 0.16);
            const zIndex = 30 - absOffset;

            return (
              <motion.div
                key={card.id || `card-${card.displayIndex}`}
                onClick={() => {
                  if (isCenter) {
                    handlePlayCard(card, card.displayIndex);
                  } else {
                    setCenterIndex(card.displayIndex);
                  }
                }}
                onDoubleClick={() => {
                  if (isCenter) {
                    setCurrentView("player");
                  }
                }}
                style={{
                  position: "absolute",
                  width: SLEEVE_SIZE,
                  height: SLEEVE_SIZE,
                  zIndex,
                  transformStyle: "preserve-3d",
                  cursor: "pointer",
                  willChange: "transform, opacity",
                  backfaceVisibility: "hidden",
                }}
                initial={{
                  x: card.offset > 0 ? x + 90 : x - 90,
                  opacity: 0,
                  scale: scale * 0.9,
                  rotateY,
                  z,
                }}
                animate={{
                  x,
                  z,
                  rotateY,
                  scale,
                  opacity,
                }}
                exit={{
                  x: card.offset > 0 ? x + 90 : x - 90,
                  opacity: 0,
                  scale: scale * 0.9,
                  transition: { duration: 0.18 },
                }}
                transition={COVER_FLOW_SPRING}
                className="group flex items-center justify-center transform-gpu"
              >
                {/* 内层视差与黑胶互动层 */}
                <motion.div
                  className="relative w-full h-full flex items-center justify-center transform-gpu"
                  style={{
                    transformStyle: "preserve-3d",
                    rotateX: isCenter ? smoothTiltX : 0,
                    rotateY: isCenter ? smoothTiltY : 0,
                  }}
                  onMouseMove={isCenter ? handleMouseMove : undefined}
                  onMouseEnter={isCenter ? handleMouseEnterCard : undefined}
                  onMouseLeave={isCenter ? handleMouseLeaveCard : undefined}
                >
                  {/* ─── 1. 极简唱片轮廓（仅播放中缓慢旋转，空闲静止） ─── */}
                  <motion.div
                    initial={false}
                    animate={{
                      x: isCenter ? (isCenterHovered ? 156 : 142) : 0,
                      opacity: isCenter ? 1 : 0,
                      scale: isCenter ? 1 : 0.9,
                    }}
                    transition={COVER_FLOW_SPRING}
                    style={{
                      position: "absolute",
                      top: (SLEEVE_SIZE - DISC_SIZE) / 2,
                      left: (SLEEVE_SIZE - DISC_SIZE) / 2,
                      width: DISC_SIZE,
                      height: DISC_SIZE,
                      zIndex: 0,
                      pointerEvents: "none",
                      willChange: "transform, opacity",
                      backfaceVisibility: "hidden",
                    }}
                    className={`rounded-full transform-gpu bg-[#0c0c0e] border border-line ${
                      isCenter ? "shadow-float" : ""
                    }`}
                  >
                    <div
                      className={`relative w-full h-full rounded-full flex items-center justify-center ${
                        isPlayingThis ? "vinyl-rotating-active" : ""
                      }`}
                      style={{ willChange: isPlayingThis ? "transform" : "auto" }}
                    >
                      <div className="relative w-24 h-24 rounded-full overflow-hidden border border-line">
                        <CoverImage
                          src={card.cover}
                          alt="label"
                          fill
                          size="lg"
                          sizes="96px"
                          className="object-cover"
                        />
                        <div className="absolute inset-0 m-auto w-3.5 h-3.5 rounded-full bg-surface-base border border-line-strong" />
                      </div>
                    </div>
                  </motion.div>

                  {/* ─── 2. 1:1 专辑封面 ─── */}
                  <div
                    className="relative rounded-float overflow-hidden bg-surface-content shadow-float border border-line z-10 transform-gpu"
                    style={{
                      width: SLEEVE_SIZE,
                      height: SLEEVE_SIZE,
                      transform: "translateZ(0)",
                      willChange: "transform",
                    }}
                  >
                    {/* 专辑封面 */}
                    <CoverImage
                      src={card.cover}
                      alt={card.title}
                      fill
                      size="lg"
                      sizes="360px"
                      priority={isCenter}
                      className="object-cover"
                    />

                    {/* 焦点封面：底部遮罩与歌名信息 */}
                    {isCenter ? (
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent flex flex-col justify-between p-6 z-20 pointer-events-auto">
                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCurrentView("player");
                            }}
                            className="px-3 py-1 rounded-full bg-surface-float hover:border-line-strong border border-line text-caption font-medium text-fg-secondary hover:text-fg transition-colors active:scale-95 flex items-center gap-1.5"
                            title="双击卡片或点击此按钮进入播放页"
                          >
                            <span>查看详情</span>
                          </button>

                          {isPlayingThis && (
                            <div
                              className="flex items-center gap-1 bg-surface-float px-2.5 py-1 rounded-full border border-line"
                              aria-label="正在播放"
                            >
                              <span className="w-0.5 h-2.5 bg-fg rounded-full animate-[pulse_0.8s_ease-in-out_infinite]" />
                              <span className="w-0.5 h-3.5 bg-fg rounded-full animate-[pulse_1.2s_ease-in-out_infinite]" />
                              <span className="w-0.5 h-2 bg-fg rounded-full animate-[pulse_0.6s_ease-in-out_infinite]" />
                            </div>
                          )}
                        </div>

                        {/* 中间播放/暂停按钮 */}
                        <div className="flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-200 transform scale-95 group-hover:scale-100 pointer-events-none">
                          <div className="w-14 h-14 rounded-full bg-surface-float border border-line-strong flex items-center justify-center text-fg shadow-float transition-colors pointer-events-auto">
                            {isPlayingThis ? (
                              <Pause className="w-6 h-6 fill-current" />
                            ) : (
                              <Play className="w-6 h-6 fill-current ml-0.5" />
                            )}
                          </div>
                        </div>

                        {/* 底部歌名与歌手 */}
                        <div className="min-w-0 text-left">
                          <h3 className="text-heading font-semibold text-fg tracking-tight truncate leading-snug">
                            {card.title}
                          </h3>
                          <p className="text-body text-fg-secondary font-medium truncate mt-0.5">
                            {card.artist}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="absolute inset-0 bg-black/55 flex items-end p-4 z-20">
                        <p className="text-caption text-fg-secondary truncate font-medium">
                          {card.title}
                        </p>
                      </div>
                    )}
                  </div>
                </motion.div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
};
