"use client";

import React, { useEffect, useRef, useCallback, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import { isAnyPanelOpen } from "@/store/actions/shellActions";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";
import { useBilingualLyricParser } from "@/hooks/useBilingualLyricParser";
import { useLyricSettingsStore } from "@/store/lyricSettingsStore";
import { useAlbumTheme } from "@/hooks/useAlbumTheme";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { surfaceClassName } from "@/components/ui/base";

import { Settings, Music2, X } from "lucide-react";
import { LyricSettingsPanel } from "./LyricSettingsPanel";

interface FullscreenLyricsProps {
  isOpen: boolean;
  onClose: () => void;
  lyrics?: string;
  translationLyrics?: string;
  transliterationLyrics?: string;
}

const DEFAULT_TRANSLATION_COLOR = "rgba(255,255,255,0.9)";
const DEFAULT_INACTIVE_COLOR = "rgba(255,255,255,0.7)";
const CLICK_DELAY = 300;

export const FullscreenLyrics: React.FC<FullscreenLyricsProps> = ({
  isOpen,
  onClose,
  lyrics: originalLyrics,
  translationLyrics,
  transliterationLyrics,
}) => {
  const currentTime = usePlaybackClock((state) => state.currentTime);
  const currentSong = usePlayerStore((state) => state.currentSong);
  const seekTo = useAudioStore((state) => state.seekTo);
  const duration = usePlaybackClock((state) => state.duration);

  const { themeColors } = useAlbumTheme(currentSong?.cover);
  const prefersReducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");

  const showTranslation = useLyricSettingsStore((state) => state.showTranslation);
  const showTransliteration = useLyricSettingsStore((state) => state.showTransliteration);
  const fontSize = useLyricSettingsStore((state) => state.fontSize);
  const fontFamily = useLyricSettingsStore((state) => state.fontFamily);
  const fontWeight = useLyricSettingsStore((state) => state.fontWeight);
  const alignment = useLyricSettingsStore((state) => state.alignment);
  const currentLineColor = useLyricSettingsStore((state) => state.currentLineColor);
  const inactiveLineColor = useLyricSettingsStore((state) => state.inactiveLineColor);
  const translationColor = useLyricSettingsStore((state) => state.translationColor);
  const textShadow = useLyricSettingsStore((state) => state.textShadow);
  const textShadowColor = useLyricSettingsStore((state) => state.textShadowColor);
  const textShadowBlur = useLyricSettingsStore((state) => state.textShadowBlur);
  const textStroke = useLyricSettingsStore((state) => state.textStroke);
  const textStrokeColor = useLyricSettingsStore((state) => state.textStrokeColor);
  const textStrokeWidth = useLyricSettingsStore((state) => state.textStrokeWidth);

  const originalContent = originalLyrics || currentSong?.lyrics || "";
  const translationContent = translationLyrics || currentSong?.translationLyrics || "";
  const transliterationContent = transliterationLyrics || currentSong?.transliterationLyrics || "";

  const { lyrics, getCurrentLyricIndex, hasLyrics } = useBilingualLyricParser(
    originalContent,
    translationContent,
    transliterationContent
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const lyricsContainerRef = useRef<HTMLDivElement>(null);
  const currentIndex = getCurrentLyricIndex(currentTime);
  const [showSettings, setShowSettings] = useState(false);
  const [showHint, setShowHint] = useState(true);

  const lastClickTimeRef = useRef<number>(0);

  // 隐藏退出提示
  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        setShowHint(false);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  // Esc 每次只退一层：先收设置，再退出全屏歌词。捕获阶段截断，免得又被全局快捷键拿去返回首页
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.isComposing) return;
      if (showSettings) setShowSettings(false);
      else if (isAnyPanelOpen()) return;
      else onClose();
      e.preventDefault();
      e.stopImmediatePropagation();
    };

    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [isOpen, onClose, showSettings]);

  // 点歌词跳到那一句，点空白处退出；跳转后短时间内的第二下不算退出
  const handleLyricsClick = useCallback(
    (e: React.MouseEvent) => {
      const line = (e.target as HTMLElement).closest<HTMLElement>("[data-lyric-time]");
      if (line) {
        lastClickTimeRef.current = Date.now();
        seekTo(Number(line.dataset.lyricTime));
        return;
      }

      const now = Date.now();
      if (now - lastClickTimeRef.current < CLICK_DELAY) {
        return;
      }

      lastClickTimeRef.current = now;
      onClose();
    },
    [onClose, seekTo]
  );

  // 字体映射
  const fontFamilyClass = React.useMemo(() => {
    switch (fontFamily) {
      case "serif":
        return "font-serif";
      case "cursive":
        return "font-mono";
      default:
        return "font-sans";
    }
  }, [fontFamily]);

  // 对齐映射
  const alignmentClass = React.useMemo(() => {
    switch (alignment) {
      case "left":
        return "items-start text-left";
      case "right":
        return "items-end text-right";
      default:
        return "items-center text-center";
    }
  }, [alignment]);

  const lyricRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [offsetY, setOffsetY] = useState(0);

  // 初始化 refs 数组
  useEffect(() => {
    lyricRefs.current = lyricRefs.current.slice(0, lyrics.merged.length);
  }, [lyrics.merged]);

  const [containerHeight, setContainerHeight] = useState(0);

  // 监听容器大小变化
  useEffect(() => {
    if (!lyricsContainerRef.current) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerHeight(entry.contentRect.height);
      }
    });

    observer.observe(lyricsContainerRef.current);
    return () => observer.disconnect();
  }, []);

  const isInstrumentalOrShort = React.useMemo(() => {
    return hasLyrics && lyrics.merged.length <= 3;
  }, [hasLyrics, lyrics.merged.length]);

  // 计算偏移量以居中当前歌词
  useEffect(() => {
    if (isInstrumentalOrShort) {
      // 纯音乐/超短曲时把歌词偏移归零（跟随外部派生值）
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setOffsetY(0);
      return;
    }

    if (currentIndex >= 0 && lyricRefs.current[currentIndex] && containerHeight > 0) {
      const element = lyricRefs.current[currentIndex];
      const elementTop = element!.offsetTop;
      const elementHeight = element!.offsetHeight;

      const targetY = containerHeight / 2 - elementTop - elementHeight / 2;
      setOffsetY(targetY);
    } else if (currentIndex === -1 || containerHeight === 0) {
      setOffsetY(0);
    }
  }, [currentIndex, lyrics.merged, containerHeight, isInstrumentalOrShort]);

  // 滚动过渡配置
  const scrollTransition = React.useMemo(
    () =>
      prefersReducedMotion
        ? { duration: 0.15 }
        : {
            type: "spring" as const,
            stiffness: 80,
            damping: 25,
            mass: 1,
            restDelta: 0.01,
          },
    [prefersReducedMotion]
  );

  const floatingButtonClass = `${surfaceClassName("float")} rounded-full p-3 text-fg-secondary hover:text-fg hover:bg-white/15 hover:border-white/25 hover:shadow-glow transition-all duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60`;

  const hasCustomInactiveColor =
    Boolean(inactiveLineColor) && inactiveLineColor !== DEFAULT_INACTIVE_COLOR;
  const hasCustomTranslationColor =
    Boolean(translationColor) && translationColor !== DEFAULT_TRANSLATION_COLOR;

  const progressPercent = Math.min(100, Math.max(0, (currentTime / (duration || 1)) * 100));

  if (!isOpen) return null;

  return (
    <div className="fullscreen-lyrics-root">
      <motion.div
        ref={containerRef}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.3 }}
        className="fixed inset-0 z-50 overflow-hidden bg-surface-base"
      >
        {/* 背景层 - 专辑封面模糊与主题色渐变（歌词背景允许渐变） */}
        <div className="absolute inset-0">
          {currentSong?.cover && (
            <div
              style={{
                backgroundImage: `url(${currentSong.cover})`,
                backgroundSize: "cover",
                backgroundPosition: "center",
                filter: "blur(100px) brightness(0.25) saturate(1.2)",
                position: "absolute",
                inset: "-10%",
              }}
            />
          )}

          <div
            className="absolute inset-0 opacity-60"
            style={{
              background: `linear-gradient(
                135deg, 
                ${themeColors.primary} 0%, 
                ${themeColors.secondary} 50%, 
                ${themeColors.accent} 100%
              )`,
            }}
          />

          <div className="absolute inset-0 bg-black/25" />

          {/* 丝绒暗角遮罩 - 保证明暗封面下白色歌词均清晰易读 */}
          <div
            data-backdrop-vignette
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                "radial-gradient(ellipse at center, rgba(11,11,12,0.08) 0%, rgba(11,11,12,0.52) 100%)",
            }}
          />
        </div>

        {/* 左上角：歌词设置按钮 */}
        <button
          type="button"
          data-settings-button
          aria-label="歌词设置"
          onClick={() => setShowSettings(true)}
          className={`absolute top-8 left-8 z-30 ${floatingButtonClass}`}
        >
          <Settings className="w-5 h-5" />
        </button>

        {/* 右上角：退出全屏歌词按钮 */}
        <button
          type="button"
          data-close-button
          aria-label="退出全屏歌词"
          onClick={onClose}
          className={`absolute top-8 right-8 z-30 ${floatingButtonClass}`}
        >
          <X className="w-5 h-5" />
        </button>

        {/* 歌词显示区域 */}
        <div
          ref={lyricsContainerRef}
          onClick={handleLyricsClick}
          className="absolute inset-x-0 top-0 bottom-28 overflow-hidden px-8 cursor-pointer z-10"
          style={{
            maskImage: isInstrumentalOrShort
              ? "none"
              : "linear-gradient(to bottom, transparent 0%, black 20%, black 80%, transparent 100%)",
            WebkitMaskImage: isInstrumentalOrShort
              ? "none"
              : "linear-gradient(to bottom, transparent 0%, black 20%, black 80%, transparent 100%)",
          }}
        >
          {!hasLyrics ? (
            <div
              className={`h-full flex flex-col justify-center items-center ${alignmentClass} space-y-4`}
            >
              <div className="w-16 h-16 rounded-float bg-surface-float backdrop-blur-glass border border-line-strong shadow-float flex items-center justify-center mb-2 text-fg">
                <Music2 className="w-8 h-8" />
              </div>
              <p className={`${fontFamilyClass} text-fg text-display font-bold tracking-tight`}>
                暂无歌词
              </p>
              <p className={`${fontFamilyClass} text-fg-secondary text-subhead font-medium`}>
                点击任意位置退出
              </p>
            </div>
          ) : isInstrumentalOrShort ? (
            /* 纯音乐 / 短歌词居中展示 */
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              className="w-full h-full flex flex-col justify-center items-center text-center px-4"
            >
              <div
                data-instrumental-icon
                className="w-16 h-16 rounded-float bg-surface-float backdrop-blur-glass border border-line-strong shadow-float flex items-center justify-center mb-8 text-fg"
              >
                <Music2 className="w-8 h-8" />
              </div>

              <div className="space-y-5 max-w-xl">
                {lyrics.merged.map((lyric, idx) => {
                  const isCurrent = idx === currentIndex || (currentIndex === -1 && idx === 0);
                  return (
                    <div
                      key={`${lyric.time}-${idx}`}
                      data-lyric-time={lyric.time}
                      className="flex flex-col items-center"
                    >
                      <p
                        className={`${fontFamilyClass} tracking-tight transition-colors duration-300 ${
                          isCurrent ? "text-fg" : "text-fg-tertiary"
                        }`}
                        style={{
                          fontSize: isCurrent
                            ? `${Math.max(32, fontSize + 16)}px`
                            : `${Math.max(18, fontSize + 2)}px`,
                          lineHeight: 1.3,
                          fontWeight: isCurrent ? Math.max(700, fontWeight) : 500,
                          color: isCurrent ? currentLineColor || undefined : undefined,
                          textShadow: isCurrent
                            ? textShadow
                              ? `0 2px 16px rgba(0,0,0,0.75), 0 0 ${textShadowBlur}px ${textShadowColor || "rgba(255,255,255,0.3)"}`
                              : "0 2px 16px rgba(0,0,0,0.75), 0 0 32px rgba(255,255,255,0.26)"
                            : "0 1px 8px rgba(0,0,0,0.45)",
                        }}
                      >
                        {lyric.original}
                      </p>

                      {isCurrent && (
                        <motion.div
                          layoutId="fullscreenInstrumentalUnderline"
                          data-instrumental-underline
                          className="mt-4 h-0.5 rounded-full bg-gradient-to-r from-transparent via-white/90 to-transparent shadow-glow"
                          style={{ width: "48%" }}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </motion.div>
          ) : (
            <motion.div
              animate={{ y: offsetY }}
              transition={scrollTransition}
              className={`absolute top-0 left-0 right-0 flex flex-col ${alignmentClass} space-y-10 max-w-5xl mx-auto w-full px-6`}
              style={{
                paddingTop: containerHeight / 2,
                paddingBottom: containerHeight / 2,
                willChange: "transform",
              }}
            >
              {lyrics.merged.map((lyric, idx) => {
                const isCurrent = idx === currentIndex;
                const distance = Math.abs(idx - currentIndex);
                const isNear = distance <= 3;
                const targetOpacity = isCurrent
                  ? 1
                  : isNear
                    ? Math.max(0.35, 0.65 - distance * 0.12)
                    : 0.2;
                const targetFilter =
                  prefersReducedMotion || isCurrent
                    ? "blur(0px)"
                    : isNear
                      ? `blur(${Math.min(distance * 0.45, 1.8)}px)`
                      : "blur(2.8px)";

                return (
                  <motion.div
                    key={`${lyric.time}-${idx}`}
                    data-lyric-line
                    data-lyric-time={lyric.time}
                    title="跳到这一句"
                    data-active={isCurrent ? "true" : "false"}
                    data-blur={targetFilter}
                    ref={(el) => {
                      lyricRefs.current[idx] = el;
                    }}
                    initial={false}
                    animate={{
                      scale: isCurrent ? (prefersReducedMotion ? 1 : 1.04) : 1,
                      opacity: targetOpacity,
                      filter: targetFilter,
                    }}
                    transition={
                      prefersReducedMotion ? { duration: 0.15 } : { duration: 0.4, ease: "easeOut" }
                    }
                    className={`flex flex-col ${alignmentClass}`}
                  >
                    {/* 原文 */}
                    <p
                      className={`${fontFamilyClass} leading-snug tracking-tight text-fg`}
                      style={{
                        fontSize: isCurrent
                          ? `${Math.max(28, fontSize + 14)}px`
                          : `${Math.max(18, fontSize + 2)}px`,
                        lineHeight: 1.3,
                        fontWeight: isCurrent
                          ? Math.max(700, fontWeight)
                          : Math.max(500, fontWeight - 100),
                        color: isCurrent
                          ? currentLineColor || undefined
                          : hasCustomInactiveColor
                            ? inactiveLineColor
                            : undefined,
                        textShadow: isCurrent
                          ? textShadow
                            ? `0 2px 14px rgba(0,0,0,0.72), 0 0 ${textShadowBlur}px ${textShadowColor || "rgba(255,255,255,0.28)"}`
                            : "0 2px 14px rgba(0,0,0,0.72), 0 0 28px rgba(255,255,255,0.22)"
                          : "0 1px 6px rgba(0,0,0,0.45)",
                        WebkitTextStroke:
                          isCurrent && textStroke
                            ? `${textStrokeWidth}px ${textStrokeColor}`
                            : "none",
                      }}
                    >
                      {lyric.original}
                    </p>

                    {/* 翻译 */}
                    {showTranslation && lyric.translation && (
                      <p
                        className={`${fontFamilyClass} mt-4 font-medium text-fg-secondary`}
                        style={{
                          fontSize: isCurrent
                            ? `${Math.max(18, fontSize + 2)}px`
                            : `${Math.max(15, fontSize - 2)}px`,
                          lineHeight: 1.4,
                          color:
                            isCurrent && hasCustomTranslationColor ? translationColor : undefined,
                        }}
                      >
                        {lyric.translation}
                      </p>
                    )}

                    {/* 音译 */}
                    {showTransliteration && lyric.transliteration && (
                      <p
                        className={`${fontFamilyClass} mt-2 italic font-light text-fg-secondary`}
                        style={{
                          fontSize: isCurrent
                            ? `${Math.max(16, fontSize)}px`
                            : `${Math.max(13, fontSize - 4)}px`,
                          lineHeight: 1.4,
                        }}
                      >
                        {lyric.transliteration}
                      </p>
                    )}
                  </motion.div>
                );
              })}
            </motion.div>
          )}
        </div>

        {/* 底部歌曲信息 */}
        <div className="absolute bottom-6 left-0 right-0 px-8 text-center pointer-events-none">
          <h3 className="text-fg text-subhead font-medium mb-1 truncate">
            {currentSong?.title || "未选择歌曲"}
          </h3>
          <p className="text-fg-secondary text-body truncate">{currentSong?.artist || ""}</p>
        </div>

        {/* 点击提示 */}
        <AnimatePresence>
          {showHint && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="absolute bottom-20 inset-x-0 text-center pointer-events-none"
            >
              <p className="text-fg-tertiary text-caption">点歌词跳转，点空白处退出</p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 进度指示器 */}
        <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/10">
          <div
            data-progress-fill
            className="h-full bg-fg/75 shadow-glow transition-[width] duration-150"
            style={{
              width: `${progressPercent}%`,
            }}
          />
        </div>
      </motion.div>

      {/* 设置面板 */}
      <LyricSettingsPanel isOpen={showSettings} onClose={() => setShowSettings(false)} />
    </div>
  );
};
