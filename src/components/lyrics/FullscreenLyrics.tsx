"use client";

import React, { useEffect, useRef, useCallback, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import { isAnyPanelOpen } from "@/store/actions/shellActions";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";
import { useBilingualLyricParser } from "@/hooks/useBilingualLyricParser";
import { useLyricSettingsStore } from "@/store/lyricSettingsStore";
import { useCoverBrightness } from "@/hooks/useCoverBrightness";
import { useIdleHide } from "@/hooks/useIdleHide";
import { useViewportSize } from "@/hooks/useHomeStageLayout";
import { useMediaQuery } from "@/hooks/useMediaQuery";

import { Settings, Music2, X } from "lucide-react";
import { FullscreenLyricsDock } from "./FullscreenLyricsDock";
import { LyricSettingsPanel } from "./LyricSettingsPanel";
import {
  computeFullscreenLyricLayout,
  INACTIVE_LINE_SCALE,
  lyricAlignClass,
  lyricFontClass,
  lyricSpacing,
} from "@/lib/lyrics/lyricLayout";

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
  const currentSong = usePlayerStore((state) => state.currentSong);
  const seekTo = useAudioStore((state) => state.seekTo);
  const isPlaying = usePlaybackClock((state) => state.isPlaying);
  const coverBrightness = useCoverBrightness(currentSong?.cover);
  const viewport = useViewportSize();
  const prefersReducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");

  const showTranslation = useLyricSettingsStore((state) => state.showTranslation);
  const showTransliteration = useLyricSettingsStore((state) => state.showTransliteration);
  const fontSize = useLyricSettingsStore((state) => state.fontSize);
  const lineHeight = useLyricSettingsStore((state) => state.lineHeight);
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

  const { lyrics, getCurrentLyricIndex, hasLyrics, hasTranslation } = useBilingualLyricParser(
    originalContent,
    translationContent,
    transliterationContent
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const lyricsContainerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // 只订阅「第几句」，不跟着时间每秒重绘整页
  const currentIndex = usePlaybackClock((state) => getCurrentLyricIndex(state.currentTime));
  const [showSettings, setShowSettings] = useState(false);
  const [showHint, setShowHint] = useState(true);

  const lastClickTimeRef = useRef<number>(0);
  const controlsHidden = useIdleHide(!isPlaying || showSettings);
  // 触屏上控件隐藏时，点空白处先叫出控件，不直接退出
  const tapOnlyWakesRef = useRef(false);

  const layout = computeFullscreenLyricLayout(viewport.width, viewport.height, fontSize);
  const spacing = lyricSpacing(lineHeight, layout.fontSize * 0.55);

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

      if (tapOnlyWakesRef.current) return;

      const now = Date.now();
      if (now - lastClickTimeRef.current < CLICK_DELAY) {
        return;
      }

      lastClickTimeRef.current = now;
      onClose();
    },
    [onClose, seekTo]
  );

  const fontFamilyClass = lyricFontClass(fontFamily);
  const alignmentClass = lyricAlignClass(alignment);

  const lyricRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [offsetY, setOffsetY] = useState(0);

  // 初始化 refs 数组
  useEffect(() => {
    lyricRefs.current = lyricRefs.current.slice(0, lyrics.merged.length);
  }, [lyrics.merged]);

  const [containerHeight, setContainerHeight] = useState(0);
  const [listHeight, setListHeight] = useState(0);

  // 监听容器大小变化
  useEffect(() => {
    const container = lyricsContainerRef.current;
    if (!container) return;

    // 译文开关、字号、窗口变化都会改变列表高度，跟着重新居中
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === container) setContainerHeight(entry.contentRect.height);
        else setListHeight(entry.contentRect.height);
      }
    });

    observer.observe(container);
    if (listRef.current) observer.observe(listRef.current);
    return () => observer.disconnect();
  }, [lyrics.merged]);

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
  }, [currentIndex, lyrics.merged, containerHeight, listHeight, isInstrumentalOrShort]);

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

  const fadeClass = `transition-opacity duration-500 ${
    controlsHidden ? "opacity-0 pointer-events-none" : "opacity-100"
  }`;
  const buttonOffset = layout.phone || viewport.height < 480 ? 12 : 24;
  const floatingButtonClass = `absolute z-30 rounded-full p-3 border border-line-strong bg-white/10 text-fg-secondary hover:text-fg hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${fadeClass}`;

  const hasCustomInactiveColor =
    Boolean(inactiveLineColor) && inactiveLineColor !== DEFAULT_INACTIVE_COLOR;
  const hasCustomTranslationColor =
    Boolean(translationColor) && translationColor !== DEFAULT_TRANSLATION_COLOR;

  if (!isOpen) return null;

  return (
    <div className="fullscreen-lyrics-root">
      <motion.div
        ref={containerRef}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.3 }}
        className={`fixed inset-0 z-50 overflow-hidden bg-surface-base ${controlsHidden ? "cursor-none" : ""}`}
        onPointerDownCapture={(e) => {
          tapOnlyWakesRef.current = controlsHidden && e.pointerType !== "mouse";
        }}
      >
        {/* 背景层：模糊封面，亮度按封面本身调到白字清楚的程度 */}
        <div className="absolute inset-0 pointer-events-none">
          {currentSong?.cover && (
            <div
              data-backdrop-cover
              className="absolute -inset-[10%] bg-cover bg-center"
              style={{
                backgroundImage: `url("${currentSong.cover}")`,
                filter: `blur(80px) brightness(${coverBrightness}) saturate(1.15)`,
              }}
            />
          )}
          {/* 四周略暗，托住上下两端的控件 */}
          <div
            data-backdrop-vignette
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(ellipse at center, rgba(11,11,12,0) 30%, rgba(11,11,12,0.5) 100%)",
            }}
          />
        </div>

        {/* 左上角：歌词设置按钮 */}
        <button
          type="button"
          data-settings-button
          aria-label="歌词设置"
          onClick={() => setShowSettings(true)}
          data-keep-visible
          className={floatingButtonClass}
          style={{ top: buttonOffset, left: buttonOffset }}
        >
          <Settings className="w-5 h-5" />
        </button>

        {/* 右上角：退出全屏歌词按钮 */}
        <button
          type="button"
          data-close-button
          aria-label="退出全屏歌词"
          onClick={onClose}
          data-keep-visible
          className={floatingButtonClass}
          style={{ top: buttonOffset, right: buttonOffset }}
        >
          <X className="w-5 h-5" />
        </button>

        {/* 歌词显示区域 */}
        <div
          ref={lyricsContainerRef}
          onClick={handleLyricsClick}
          className={`absolute inset-x-0 overflow-hidden px-4 z-10 ${controlsHidden ? "cursor-none" : "cursor-pointer"}`}
          style={{
            top: layout.top,
            bottom: layout.bottom,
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
              className="w-full h-full flex flex-col justify-center items-center text-center px-2"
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
                            ? `${layout.fontSize}px`
                            : `${Math.round(layout.fontSize * INACTIVE_LINE_SCALE)}px`,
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
                      {showTranslation && lyric.translation && (
                        <p className={`${fontFamilyClass} mt-2 text-title text-fg-secondary`}>
                          {lyric.translation}
                        </p>
                      )}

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
              ref={listRef}
              animate={{ y: offsetY }}
              transition={scrollTransition}
              className={`absolute inset-x-0 top-0 mx-auto flex w-full max-w-6xl flex-col px-6 ${alignmentClass}`}
              style={{
                paddingTop: containerHeight / 2,
                paddingBottom: containerHeight / 2,
                gap: spacing.gap,
                willChange: "transform",
              }}
            >
              {lyrics.merged.map((lyric, idx) => {
                const isCurrent = idx === currentIndex;
                const distance = Math.abs(idx - currentIndex);
                // 远处的句子主要靠变淡，只带一点点模糊
                const targetOpacity = isCurrent ? 1 : Math.max(0.22, 0.68 - distance * 0.1);
                const targetFilter =
                  prefersReducedMotion || isCurrent
                    ? "blur(0px)"
                    : `blur(${Math.min(distance * 0.2, 1).toFixed(1)}px)`;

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
                      scale: isCurrent ? 1 : INACTIVE_LINE_SCALE,
                      opacity: targetOpacity,
                      filter: targetFilter,
                    }}
                    transition={
                      prefersReducedMotion ? { duration: 0.15 } : { duration: 0.4, ease: "easeOut" }
                    }
                    className={`flex flex-col ${alignmentClass}`}
                    style={{ transformOrigin: alignment, textWrap: "balance" }}
                  >
                    {/* 原文 */}
                    <p
                      className={`${fontFamilyClass} tracking-tight text-fg`}
                      style={{
                        fontSize: layout.fontSize,
                        lineHeight: spacing.lineHeight,
                        // 粗细不随当前句变化，免得切句时折行跳动
                        fontWeight,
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
                        className={`${fontFamilyClass} mt-2 font-medium text-fg-secondary`}
                        style={{
                          fontSize: Math.round(layout.fontSize * 0.54),
                          lineHeight: spacing.lineHeight,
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
                        className={`${fontFamilyClass} mt-1.5 font-light text-fg-secondary`}
                        style={{
                          fontSize: Math.round(layout.fontSize * 0.46),
                          lineHeight: spacing.lineHeight,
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

        {/* 底栏：歌曲、播放键、译文开关 */}
        <div
          data-keep-visible
          className={`absolute inset-x-0 bottom-0 z-20 ${layout.phone ? "px-4 pb-3" : "px-8 pb-5"} ${fadeClass}`}
        >
          <FullscreenLyricsDock phone={layout.phone} hasTranslation={hasTranslation} />
        </div>

        {/* 点击提示 */}
        <AnimatePresence>
          {showHint && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="absolute inset-x-16 text-center pointer-events-none"
              style={{ top: buttonOffset + 14 }}
            >
              <p className="text-fg-tertiary text-caption">点歌词跳转，点空白处退出</p>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* 设置面板 */}
      <LyricSettingsPanel isOpen={showSettings} onClose={() => setShowSettings(false)} />
    </div>
  );
};
