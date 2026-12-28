"use client";

import React, { useState, useCallback, memo, useEffect, useRef } from "react";

import dynamic from "next/dynamic";
import Image from "next/image";
import { motion, AnimatePresence, useMotionValue, useReducedMotion } from "framer-motion";
import type { MotionValue } from "framer-motion";
import { useAudioStore } from "@/store/audioStore";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";
import { usePlayerStore, type LoopMode } from "@/store/playerStore";
import type { AudioError } from "@/store/audioStore";
import { MISSING_AUDIO_SOURCE_HELP_TEXT } from "@/lib/audio/playableAudioSource";
import { usePanelStore } from "@/store/panelStore";
import { useUiShellStore } from "@/store/uiShellStore";
import { useFavoritesStore } from "@/store/favoritesStore";
import { useABLoopStore } from "@/store/abLoopStore";
import { GlassProgressBar } from "@/components/shared/GlassProgressBar";
import { useAlbumTheme } from "@/hooks/useAlbumTheme";
import { getAudioAnalyser } from "@/hooks/useAudioPlayer";
import { analyserHub } from "@/lib/audio/AnalyserHub";
import { AudioEngine } from "@/lib/audio/AudioEngine";
import { AppleAudioSourceIndicator } from "@/components/player/AppleAudioSourceIndicator";
import { PanelErrorBoundary } from "@/components/shared/PanelErrorBoundary";
import { useModKeyLabel } from "@/hooks/useModKeyLabel";
import { usePlayerLayout } from "@/hooks/usePlayerLayout";
import { smoothAudioValue } from "@/lib/audio/audioMotionSmoothing";
import { usePlaybackRuntimeStore } from "@/store/playbackRuntimeStore";
import {
  getPlayer3DAuraOpacity,
  getPlayer3DCoverScale,
  getPlayer3DTrackMotion,
  isPlayer3DVisualsActive,
  PLAYER3D_PRESENCE_MODE,
  readPlayer3DAudioLevel,
  shouldRunPlayer3DFrameLoop,
} from "@/components/player/player3dMotion";
import { Surface, Toast } from "@/components/ui/base";
import {
  Sparkles,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Repeat,
  Repeat1,
  Shuffle,
  Volume2,
  VolumeX,
  ListMusic,
  Maximize2,
} from "lucide-react";

const CHUNK_RETRY_PREFIX = "dynamic-import-retry:";

const loadWithChunkRetry = async <T,>(importer: () => Promise<T>, retryKey: string): Promise<T> => {
  try {
    return await importer();
  } catch (error) {
    const shouldRetry =
      typeof window !== "undefined" &&
      error instanceof Error &&
      /ChunkLoadError|Loading chunk .* failed/i.test(error.message);

    if (!shouldRetry) {
      throw error;
    }

    const storageKey = `${CHUNK_RETRY_PREFIX}${retryKey}`;
    const hasRetried = window.sessionStorage.getItem(storageKey) === "1";

    if (!hasRetried) {
      window.sessionStorage.setItem(storageKey, "1");
      window.location.reload();
    } else {
      window.sessionStorage.removeItem(storageKey);
    }

    throw error;
  }
};

// Lazy Load Sub-components
const LyricVisualizer = dynamic(
  () =>
    loadWithChunkRetry(
      () => import("@/components/lyrics/LyricVisualizer").then((m) => m.LyricVisualizer),
      "lyric-visualizer"
    ),
  { ssr: false }
);
const FullscreenLyrics = dynamic(
  () =>
    loadWithChunkRetry(
      () => import("@/components/lyrics/FullscreenLyrics").then((m) => m.FullscreenLyrics),
      "fullscreen-lyrics"
    ),
  { ssr: false }
);

const GlassRadarWidget = dynamic(
  () =>
    loadWithChunkRetry(
      () => import("@/components/widgets/GlassRadarWidget").then((m) => m.GlassRadarWidget),
      "glass-radar-widget"
    ),
  { ssr: false }
);
const MusicBackstory = dynamic(
  () =>
    loadWithChunkRetry(
      () => import("@/components/widgets/MusicBackstory").then((m) => m.MusicBackstory),
      "music-backstory"
    ),
  { ssr: false }
);

const HeartIcon = memo(({ filled }: { filled: boolean }) => (
  <svg
    className={`w-5 h-5 transition-colors ${filled ? "text-danger fill-danger" : "text-fg-secondary"}`}
    fill={filled ? "currentColor" : "none"}
    stroke="currentColor"
    viewBox="0 0 24 24"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
    />
  </svg>
));
HeartIcon.displayName = "HeartIcon";

interface CoverThemeColors {
  primary: string;
  secondary: string;
  accent?: string;
}

interface CoverWith3DEffectProps {
  cover?: string;
  title: string;
  isPlaying: boolean;
  albumId?: string;
  auraOpacity: MotionValue<number>;
  coverScale: MotionValue<number>;
  themeColors?: CoverThemeColors | null;
}

const APPLE_SPRING_CONFIG = {
  type: "spring" as const,
  stiffness: 400,
  damping: 35,
  mass: 1,
  bounce: 0,
};

const DEFAULT_COVER_SRC = "/default-cover.svg";

/** 播放器抛出的原始错误是英文，界面只给中文说明；原文仍在控制台可查 */
function describePlaybackError(error: AudioError): string {
  const isReadable = /[\u4e00-\u9fff]/.test(error.message);
  if (error.type === "network") {
    return isReadable ? `${error.message}：请检查网络连接后重试` : "网络连接有问题，请检查后重试";
  }
  if (error.type === "load") {
    const reason = isReadable ? error.message : "这首歌的音频无法播放";
    return reason.includes(MISSING_AUDIO_SOURCE_HELP_TEXT)
      ? reason
      : `${reason}：${MISSING_AUDIO_SOURCE_HELP_TEXT}`;
  }
  return isReadable ? error.message : "播放失败，请重试或更换音源";
}

const DEFAULT_THEME_PRIMARY = "rgba(0, 0, 0, 0.9)";

const CoverWith3DEffect: React.FC<CoverWith3DEffectProps> = memo(
  ({ cover, title, isPlaying, albumId, auraOpacity, coverScale, themeColors }) => {
    const shouldReduceMotion = useReducedMotion();
    const [tilt, setTilt] = useState({ x: 0, y: 0 });
    const pointerFrameRef = useRef<number | null>(null);
    const nextTiltRef = useRef({ x: 0, y: 0 });
    const hasAlbumTheme = Boolean(
      themeColors && themeColors.primary && themeColors.primary !== DEFAULT_THEME_PRIMARY
    );

    const handleMouseMove = useCallback(
      (e: React.MouseEvent<HTMLDivElement>) => {
        if (shouldReduceMotion) return;

        const rect = e.currentTarget.getBoundingClientRect();
        const centerX = rect.width / 2;
        const centerY = rect.height / 2;
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        const rotateX = ((mouseY - centerY) / centerY) * -6;
        const rotateY = ((mouseX - centerX) / centerX) * 6;

        nextTiltRef.current = { x: rotateX, y: rotateY };

        if (pointerFrameRef.current !== null) return;

        pointerFrameRef.current = requestAnimationFrame(() => {
          setTilt(nextTiltRef.current);
          pointerFrameRef.current = null;
        });
      },
      [shouldReduceMotion]
    );

    const handleMouseLeave = useCallback(() => {
      nextTiltRef.current = { x: 0, y: 0 };
      setTilt({ x: 0, y: 0 });
    }, []);

    useEffect(() => {
      return () => {
        if (pointerFrameRef.current !== null) {
          cancelAnimationFrame(pointerFrameRef.current);
        }
      };
    }, []);

    return (
      <motion.div
        layoutId={albumId ? `album-cover-${albumId}` : undefined}
        className="relative w-full"
        animate={{
          rotateX: shouldReduceMotion ? 0 : tilt.x,
          rotateY: shouldReduceMotion ? 0 : tilt.y,
          scale: isPlaying || shouldReduceMotion ? 1 : 0.99,
        }}
        transition={APPLE_SPRING_CONFIG}
        style={{
          perspective: 1200,
        }}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        <motion.div className="relative w-full aspect-square" style={{ scale: coverScale }}>
          {/* Album-derived ambient aura */}
          <div
            aria-hidden="true"
            data-aura="album"
            className="absolute -inset-8 rounded-[2.5rem] pointer-events-none transition-opacity duration-700"
            style={{
              opacity: isPlaying ? 0.85 : 0.5,
              background:
                hasAlbumTheme && themeColors
                  ? `radial-gradient(ellipse at 35% 30%, ${themeColors.primary} 0%, ${themeColors.secondary} 48%, transparent 76%)`
                  : "radial-gradient(ellipse at 50% 45%, rgba(255, 255, 255, 0.14) 0%, rgba(255, 255, 255, 0.04) 48%, transparent 74%)",
              filter: "blur(44px)",
            }}
          />

          {/* Audio-reactive breathing halo */}
          <motion.div
            aria-hidden="true"
            className="absolute -inset-4 rounded-[2.5rem] pointer-events-none"
            style={{
              opacity: auraOpacity,
              background:
                hasAlbumTheme && themeColors
                  ? `radial-gradient(ellipse at center, ${themeColors.primary} 0%, rgba(255, 255, 255, 0.14) 42%, transparent 72%)`
                  : "radial-gradient(ellipse at center, rgba(255, 255, 255, 0.45) 0%, rgba(255, 255, 255, 0.12) 38%, transparent 72%)",
              filter: "blur(24px)",
            }}
          />

          <div
            data-cover-frame="3d"
            className="relative w-full h-full rounded-card overflow-hidden border border-line-strong shadow-stage bg-surface-content"
            style={{
              transformStyle: "preserve-3d",
              transform: "translateZ(0)",
            }}
          >
            <Image
              src={cover || DEFAULT_COVER_SRC}
              alt={title}
              fill
              className="object-cover"
              priority
              unoptimized
            />
            {/* Subtle specular rim sheen */}
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-card bg-gradient-to-br from-white/[0.12] via-transparent to-black/[0.18] pointer-events-none"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-card ring-1 ring-inset ring-white/[0.12] pointer-events-none"
            />
          </div>
        </motion.div>
      </motion.div>
    );
  }
);
CoverWith3DEffect.displayName = "CoverWith3DEffect";

export const Player3D: React.FC = () => {
  const shouldReduceMotion = useReducedMotion();
  const layout = usePlayerLayout();
  const shelfKeyLabel = useModKeyLabel("L");
  const isPlaying = usePlaybackClock((state) => state.isPlaying);
  const playbackPhase = usePlaybackRuntimeStore((state) => state.phase);
  const isVisualPlaybackActive = isPlayer3DVisualsActive(
    playbackPhase,
    shouldReduceMotion === true
  );
  const isPlaybackPending = playbackPhase === "loading" || playbackPhase === "buffering";
  const audioDuration = usePlaybackClock((state) => state.duration);
  const currentSong = usePlayerStore((state) => state.currentSong);
  const duration = audioDuration || currentSong?.duration || 0;

  const bufferedRanges = useAudioStore((state) => state.bufferedRanges);
  const { themeColors } = useAlbumTheme(currentSong?.cover);
  const error = useAudioStore((state) => state.error);
  const clearError = useAudioStore((state) => state.clearError);
  const abLoopEnabled = useABLoopStore((state) => state.isEnabled);
  const pointA = useABLoopStore((state) => state.pointA);
  const pointB = useABLoopStore((state) => state.pointB);
  // 这三个 store 必须逐字段订阅：无选择器的整店订阅
  // 会订阅整个 state，播放期间 timeupdate 每秒多次写 currentTime 就会
  // 把这个大组件整体重渲染一遍。动作是稳定引用，只有下面几个**值**会触发重渲染。
  const currentView = useUiShellStore((state) => state.currentView);
  // 视图门控：Player3D 常驻挂载（切视图只改 visibility），仅靠 phase 会让
  // Home 页在后台继续跑音频采样循环。只有播放页 + confirmed playing 才排帧。
  const isPlayerViewActive = currentView === "player";
  const shouldRunFrameLoop = shouldRunPlayer3DFrameLoop({
    phase: playbackPhase,
    reducedMotion: shouldReduceMotion === true,
    isPlayerViewActive,
  });
  const setCurrentView = useUiShellStore((state) => state.setCurrentView);
  const setIsTransitioning = useUiShellStore((state) => state.setIsTransitioning);
  const panels = usePanelStore((state) => state.panels);
  const togglePanel = usePanelStore((state) => state.togglePanel);
  const isQueueOpen = Boolean(panels?.shelf3D || panels?.queue);
  const isCurrentFavorite = useFavoritesStore((state) =>
    currentSong ? state.favorites.some((s) => s.id === currentSong.id) : false
  );
  const toggleFavorite = useFavoritesStore((state) => state.toggleFavorite);

  const nextSong = useAudioStore((state) => state.nextSong);
  const prevSong = useAudioStore((state) => state.prevSong);
  const seekTo = useAudioStore((state) => state.seekTo);
  // S6-4: 混音/循环字段读 playerStore
  const volume = usePlayerStore((state) => state.volume);
  const isMuted = usePlayerStore((state) => state.isMuted);
  const volumePercent = Math.round((isMuted ? 0 : volume) * 100);
  const toggleMute = usePlayerStore((state) => state.toggleMute);
  const setVolume = usePlayerStore((state) => state.setVolume);
  const loopMode = usePlayerStore((state) => state.loopMode);
  const setLoopMode = usePlayerStore((state) => state.setLoopMode);
  const togglePlaybackIntent = useAudioStore((state) => state.togglePlaybackIntent);

  const showFullscreenLyrics = useUiShellStore((state) => state.fullscreenSurface === "lyrics");
  const setShowFullscreenLyrics = useUiShellStore((state) => state.setFullscreenLyrics);
  const audioLevelRef = useRef(0);
  const audioLastFrameAtRef = useRef(0);
  const auraOpacity = useMotionValue(0);
  const coverScale = useMotionValue(1);

  useEffect(() => {
    // 离开播放页即停表：cleanup 会取消已排的帧，回到播放页时依赖翻转，
    // effect 重启并立即 scheduleSample() 排第一帧（无需等下一轮渲染）。
    if (!shouldRunFrameLoop) {
      audioLevelRef.current = 0;
      auraOpacity.set(0);
      coverScale.set(1);
      return;
    }

    let frameId: number | null = null;
    let isDocumentVisible = document.visibilityState === "visible";
    audioLastFrameAtRef.current = 0;

    const scheduleSample = () => {
      if (isDocumentVisible && frameId === null) {
        frameId = requestAnimationFrame(sampleAudioFrame);
      }
    };

    const sampleAudioFrame = (timestamp: number) => {
      frameId = null;
      if (!isDocumentVisible) return;

      const previousFrameAt = audioLastFrameAtRef.current;
      const deltaMs = previousFrameAt ? Math.max(1, Math.min(64, timestamp - previousFrameAt)) : 16;
      audioLastFrameAtRef.current = timestamp;

      let targetLevel = 0;
      try {
        const analyser = getAudioAnalyser();
        if (analyser) {
          // 共享缓冲已经由 hub 采样过，避免同一帧重复调用 getByteFrequencyData
          targetLevel = readPlayer3DAudioLevel(analyser, analyserHub.getFrequencyData(), true);
        }
      } catch {
        targetLevel = 0;
      }

      audioLevelRef.current = smoothAudioValue(audioLevelRef.current, targetLevel, deltaMs);
      auraOpacity.set(getPlayer3DAuraOpacity(true, audioLevelRef.current));
      coverScale.set(getPlayer3DCoverScale(true, audioLevelRef.current));
      scheduleSample();
    };

    const handleVisibilityChange = () => {
      isDocumentVisible = document.visibilityState === "visible";
      audioLastFrameAtRef.current = 0;

      if (isDocumentVisible) {
        scheduleSample();
      } else if (frameId !== null) {
        cancelAnimationFrame(frameId);
        frameId = null;
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    scheduleSample();

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (frameId !== null) cancelAnimationFrame(frameId);
      audioLastFrameAtRef.current = 0;
      audioLevelRef.current = 0;
      auraOpacity.set(0);
      coverScale.set(1);
    };
  }, [auraOpacity, coverScale, shouldRunFrameLoop]);

  const handleBack = useCallback(() => {
    setIsTransitioning(true);
    requestAnimationFrame(() => {
      setCurrentView("home");
      setTimeout(() => setIsTransitioning(false), 600);
    });
  }, [setCurrentView, setIsTransitioning]);

  const handleToggleFavorite = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (currentSong) {
        toggleFavorite(currentSong);
      }
    },
    [currentSong, toggleFavorite]
  );

  const trackChangeMotion = getPlayer3DTrackMotion(shouldReduceMotion === true);
  return (
    <Surface
      level="base"
      className="absolute inset-0 flex items-center justify-center overflow-hidden"
    >
      <div
        className={`w-full max-w-7xl mx-auto h-full flex flex-col ${
          layout.phone ? "px-4" : "px-8 lg:px-16"
        }`}
        style={{ paddingTop: layout.paddingTop, paddingBottom: layout.paddingBottom }}
      >
        {/* 主要内容区域：无额外外框，直接落在底层画布上 */}
        <div className="flex-1 min-h-0">
          <div
            className={
              layout.twoColumns
                ? "grid grid-cols-2 grid-rows-[minmax(0,1fr)] gap-12 items-center w-full h-full"
                : "flex flex-col items-center gap-3 w-full h-full"
            }
          >
            {/* 左侧列：封面、曲目信息与克制操作 */}
            <motion.div
              className={`flex flex-col min-w-0 shrink-0 ${
                layout.twoColumns ? "items-start lg:pl-8" : "items-center w-full"
              }`}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            >
              {layout.coverSize > 0 && (
                <div className="relative mb-5" style={{ width: layout.coverSize }}>
                  <AnimatePresence initial={false} mode={PLAYER3D_PRESENCE_MODE}>
                    {currentSong ? (
                      <motion.div
                        key={`cover-${currentSong.id}`}
                        className="relative z-10 w-full"
                        initial={trackChangeMotion.initial}
                        animate={{ opacity: 1, y: 0 }}
                        exit={trackChangeMotion.exit}
                        transition={trackChangeMotion.transition}
                      >
                        <CoverWith3DEffect
                          cover={currentSong.cover}
                          title={currentSong.title}
                          isPlaying={isVisualPlaybackActive}
                          albumId={currentSong.id}
                          auraOpacity={auraOpacity}
                          coverScale={coverScale}
                          themeColors={themeColors}
                        />
                      </motion.div>
                    ) : (
                      <motion.div
                        key="empty-cover"
                        className="relative z-10 w-full"
                        initial={trackChangeMotion.initial}
                        animate={{ opacity: 1, y: 0 }}
                        exit={trackChangeMotion.exit}
                        transition={trackChangeMotion.transition}
                      >
                        <div className="relative w-full aspect-square rounded-card border border-line-strong bg-surface-content shadow-stage flex items-center justify-center">
                          <svg
                            className="w-20 h-20 text-fg-tertiary"
                            fill="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path d="M12 6v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z" />
                          </svg>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}

              <motion.div
                className={`w-full max-w-[500px] ${layout.twoColumns ? "text-left" : "text-center"}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.2 }}
              >
                <AnimatePresence initial={false} mode={PLAYER3D_PRESENCE_MODE}>
                  <motion.div
                    key={`track-info-${currentSong?.id ?? "empty"}`}
                    className="relative z-10"
                    initial={trackChangeMotion.initial}
                    animate={{ opacity: 1, y: 0 }}
                    exit={trackChangeMotion.exit}
                    transition={trackChangeMotion.transition}
                  >
                    {!layout.compactInfo && (
                      <div
                        className={`mb-2.5 flex ${
                          layout.twoColumns ? "justify-start" : "justify-center"
                        }`}
                      >
                        <AppleAudioSourceIndicator />
                      </div>
                    )}
                    <h2 className="text-display font-semibold text-fg tracking-tight truncate">
                      {currentSong?.title || "未选择歌曲"}
                    </h2>
                    <p className="text-subhead text-fg-secondary truncate mt-1.5">
                      {currentSong?.artist || "请选择歌曲播放"}
                    </p>
                    {currentSong?.album && !layout.compactInfo && (
                      <p className="text-caption text-fg-tertiary mt-1 truncate">
                        {currentSong.album}
                      </p>
                    )}
                  </motion.div>
                </AnimatePresence>
              </motion.div>

              <motion.div
                className="flex items-center gap-2 mt-4"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.3 }}
              >
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.94 }}
                  onClick={handleToggleFavorite}
                  disabled={!currentSong}
                  aria-label={isCurrentFavorite ? "取消收藏" : "收藏"}
                  aria-pressed={isCurrentFavorite}
                  className={`w-11 h-11 rounded-full flex items-center justify-center border backdrop-blur-glass shadow-raise hover:shadow-float transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 disabled:opacity-35 disabled:cursor-not-allowed ${
                    isCurrentFavorite
                      ? "bg-rose-500/20 border-rose-400/40 text-danger"
                      : "bg-surface-float border-line-strong text-fg-secondary hover:text-fg hover:border-white/25"
                  }`}
                  title={isCurrentFavorite ? "取消收藏" : "收藏"}
                >
                  <HeartIcon filled={isCurrentFavorite} />
                </motion.button>

                <motion.button
                  type="button"
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.94 }}
                  onClick={() => setShowFullscreenLyrics(true)}
                  aria-label="全屏歌词"
                  title="全屏歌词"
                  className="w-11 h-11 rounded-full flex items-center justify-center border border-line-strong bg-surface-float backdrop-blur-glass shadow-raise hover:shadow-float text-fg-secondary transition-all hover:text-fg hover:border-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60"
                >
                  <Maximize2 className="w-5 h-5" />
                </motion.button>

                <motion.button
                  type="button"
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.94 }}
                  onClick={() => {
                    setIsTransitioning(true);
                    requestAnimationFrame(() => {
                      setCurrentView("visualization");
                      setTimeout(() => setIsTransitioning(false), 600);
                    });
                  }}
                  aria-label="进入全屏沉浸可视化"
                  className="w-11 h-11 rounded-full flex items-center justify-center border border-line-strong bg-surface-float backdrop-blur-glass shadow-raise hover:shadow-float text-fg-secondary transition-all hover:text-fg hover:border-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60"
                  title="进入全屏沉浸可视化"
                >
                  <Sparkles className="w-5 h-5" />
                </motion.button>

                {/* 离开播放页时换 key 重建，弹出的小面板随之收起 */}
                <PanelErrorBoundary panelName="Player Widgets" silent>
                  <GlassRadarWidget key={`radar-${isPlayerViewActive}`} />
                  <MusicBackstory key={`story-${isPlayerViewActive}`} />
                </PanelErrorBoundary>
              </motion.div>
            </motion.div>

            {/* 歌词区域：点空白处进全屏；点歌词行只跳转，点按钮只做按钮的事 */}
            <motion.div
              data-testid="player-lyrics-area"
              className={`w-full min-w-0 cursor-pointer relative overflow-hidden rounded-card ${
                layout.twoColumns ? "h-full max-h-[600px]" : "flex-1 min-h-0"
              }`}
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: 0.1 }}
              onClick={(e) => {
                if ((e.target as Element).closest("button, [data-lyric-line]")) return;
                setShowFullscreenLyrics(true);
              }}
              title="点击空白处进入全屏歌词"
            >
              <LyricVisualizer key={currentSong?.id} />
            </motion.div>
          </div>
        </div>

        {/* 下方播放控制：全页唯一的 float 磨砂浮层 */}
        <motion.div
          className="mt-5"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.4 }}
        >
          <Surface
            level="float"
            className={`relative overflow-hidden max-w-4xl mx-auto ${
              layout.phone ? "px-3 py-3" : "px-8 py-4"
            }`}
          >
            {/* Subtle top-left liquid-glass specular highlight sheen */}
            <div
              aria-hidden="true"
              data-dock-sheen="specular"
              className="absolute inset-0 bg-gradient-to-tr from-white/[0.04] via-transparent to-white/[0.02] pointer-events-none"
            />
            <div className="relative z-10">
              {/* 进度条 (隔离叶子自更新) */}
              <div className="mb-2">
                <GlassProgressBar
                  duration={duration}
                  bufferedRanges={bufferedRanges}
                  abLoopEnabled={abLoopEnabled}
                  pointA={pointA}
                  pointB={pointB}
                  onSeek={seekTo}
                  disabled={!currentSong}
                  loadingShimmer={isPlayerViewActive && Boolean(currentSong)}
                />
              </div>

              {/* 控制按钮 */}
              <div className="grid grid-cols-[1fr_auto_1fr] items-center">
                {/* 左侧控制 */}
                <div className={`flex items-center ${layout.phone ? "" : "gap-3"}`}>
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => {
                      if (loopMode === "shuffle") {
                        setLoopMode("all");
                      } else {
                        setLoopMode("shuffle");
                      }
                    }}
                    aria-label="随机播放"
                    aria-pressed={loopMode === "shuffle"}
                    className={`p-2 rounded-control transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                      loopMode === "shuffle"
                        ? "text-fg bg-white/15 shadow-glow"
                        : "text-fg-tertiary hover:text-fg hover:bg-white/[0.06]"
                    }`}
                    title="随机播放"
                  >
                    <Shuffle className="w-5 h-5" />
                  </motion.button>

                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => {
                      const modes: LoopMode[] = ["none", "all", "single"];
                      const currentIndex = modes.indexOf(loopMode);
                      const nextIndex = (currentIndex + 1) % modes.length;
                      setLoopMode(modes[nextIndex]);
                    }}
                    aria-label={
                      loopMode === "single"
                        ? "单曲循环"
                        : loopMode === "all"
                          ? "列表循环"
                          : "顺序播放"
                    }
                    aria-pressed={loopMode === "all" || loopMode === "single"}
                    className={`p-2 rounded-control transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                      loopMode === "all" || loopMode === "single"
                        ? "text-fg bg-white/15 shadow-glow"
                        : "text-fg-tertiary hover:text-fg hover:bg-white/[0.06]"
                    }`}
                    title={
                      loopMode === "single"
                        ? "单曲循环"
                        : loopMode === "all"
                          ? "列表循环"
                          : "顺序播放"
                    }
                  >
                    {loopMode === "single" ? (
                      <Repeat1 className="w-5 h-5" />
                    ) : (
                      <Repeat className="w-5 h-5" />
                    )}
                  </motion.button>
                </div>

                {/* 中间播放控制 */}
                <div
                  className={`flex items-center ${layout.phone ? "min-[360px]:gap-2" : "gap-6"}`}
                >
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.08 }}
                    whileTap={{ scale: 0.92 }}
                    onClick={prevSong}
                    disabled={!currentSong}
                    aria-label="上一首"
                    className={`${layout.phone ? "p-1 min-[360px]:p-1.5" : "p-3"} rounded-full text-fg-secondary hover:text-fg hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 disabled:opacity-30`}
                  >
                    <SkipBack className={layout.phone ? "w-6 h-6" : "w-7 h-7"} />
                  </motion.button>

                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.06 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => {
                      try {
                        void AudioEngine.getInstance()
                          .resume()
                          .catch(() => undefined);
                      } catch {
                        // Playback confirmation remains owned by the media event pipeline.
                      }
                      togglePlaybackIntent();
                    }}
                    disabled={!currentSong}
                    aria-busy={isPlaybackPending}
                    aria-label={isPlaybackPending ? "正在加载或缓冲" : isPlaying ? "暂停" : "播放"}
                    title={isPlaybackPending ? "正在加载或缓冲" : isPlaying ? "暂停" : "播放"}
                    className={`${layout.phone ? "w-[52px] h-[52px]" : "w-16 h-16"} rounded-full bg-fg text-surface-base shadow-glow hover:scale-105 hover:bg-white/95 flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 disabled:opacity-30 ${
                      isPlaybackPending ? "ring-4 ring-white/25" : ""
                    }`}
                  >
                    {isPlaying ? (
                      <Pause className="w-7 h-7" fill="currentColor" />
                    ) : (
                      <Play className="w-7 h-7 ml-0.5" fill="currentColor" />
                    )}
                  </motion.button>

                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.08 }}
                    whileTap={{ scale: 0.92 }}
                    onClick={nextSong}
                    disabled={!currentSong}
                    aria-label="下一首"
                    className={`${layout.phone ? "p-1 min-[360px]:p-1.5" : "p-3"} rounded-full text-fg-secondary hover:text-fg hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 disabled:opacity-30`}
                  >
                    <SkipForward className={layout.phone ? "w-6 h-6" : "w-7 h-7"} />
                  </motion.button>
                </div>

                {/* 右侧音量与队列控制 */}
                <div className={`flex items-center justify-end ${layout.phone ? "" : "gap-3"}`}>
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={toggleMute}
                    aria-label={isMuted || volume === 0 ? "取消静音" : "静音"}
                    className="p-2 rounded-control text-fg-secondary hover:text-fg hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60"
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX className="w-5 h-5" />
                    ) : (
                      <Volume2 className="w-5 h-5" />
                    )}
                  </motion.button>
                  {/* 手机上用机身音量键，这里只留静音 */}
                  {!layout.phone && (
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.01"
                      value={isMuted ? 0 : volume}
                      onChange={(e) => setVolume(parseFloat(e.target.value))}
                      aria-label="音量"
                      style={{
                        background: `linear-gradient(to right, rgba(255,255,255,0.9) ${volumePercent}%, rgba(255,255,255,0.16) ${volumePercent}%)`,
                      }}
                      className="w-24 h-1 rounded-full appearance-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:bg-emphasis [&::-webkit-slider-thumb]:rounded-full"
                    />
                  )}

                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => togglePanel("shelf3D")}
                    aria-label="3D 空间唱片架"
                    aria-pressed={isQueueOpen}
                    className={`p-2 rounded-control transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                      isQueueOpen
                        ? "text-fg bg-white/15 shadow-glow"
                        : "text-fg-secondary hover:text-fg hover:bg-white/[0.06]"
                    }`}
                    title={`3D 空间唱片架 (快捷键 Q / ${shelfKeyLabel})`}
                  >
                    <ListMusic className="w-5 h-5" />
                  </motion.button>
                </div>
              </div>
            </div>
          </Surface>
        </motion.div>
      </div>

      <AnimatePresence>
        {showFullscreenLyrics && (
          <FullscreenLyrics
            isOpen={showFullscreenLyrics}
            onClose={() => setShowFullscreenLyrics(false)}
          />
        )}
      </AnimatePresence>

      {!showFullscreenLyrics && (
        <motion.button
          type="button"
          onClick={handleBack}
          aria-label="返回首页"
          title="返回首页"
          className={`absolute ${layout.phone ? "top-3 right-3" : "top-8 right-8"} w-11 h-11 rounded-full bg-surface-float backdrop-blur-glass border border-line-strong shadow-raise hover:shadow-float text-fg-secondary flex items-center justify-center transition-all hover:text-fg hover:border-white/25 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 z-50`}
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.3 }}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M6 18L18 6M6 6l12 12"
            />
          </svg>
        </motion.button>
      )}

      <AnimatePresence>
        {error && (
          <div
            className="absolute inset-x-4 z-50 flex justify-center pointer-events-none"
            style={{ bottom: layout.dockHeight + layout.paddingBottom + 12 }}
          >
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.95 }}
              transition={{ duration: 0.2 }}
              className="pointer-events-auto max-w-md"
            >
              <Toast
                kind="error"
                message={describePlaybackError(error)}
                action={
                  error.type === "network"
                    ? { label: "重试", onClick: () => window.location.reload() }
                    : undefined
                }
                onClose={clearError}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </Surface>
  );
};
