"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { FileText, Search, Music2 } from "lucide-react";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";
import { useBilingualLyricParser } from "@/hooks/useBilingualLyricParser";
import { useLyricSettingsStore } from "@/store/lyricSettingsStore";
import { usePanelStore } from "@/store/panelStore";
import { lyricSpacing } from "@/lib/lyrics/lyricLayout";

interface LyricVisualizerProps {
  lyrics?: string;
  translationLyrics?: string;
  transliterationLyrics?: string;
}

export const LyricVisualizer: React.FC<LyricVisualizerProps> = ({
  lyrics: originalLyrics,
  translationLyrics,
  transliterationLyrics,
}) => {
  const currentTime = usePlaybackClock((state) => state.currentTime);
  const currentSong = usePlayerStore((state) => state.currentSong);
  const seekTo = useAudioStore((state) => state.seekTo);
  const openPanel = usePanelStore((state) => state.openPanel);
  const shouldReduceMotion = useReducedMotion();
  const showTranslation = useLyricSettingsStore((state) => state.showTranslation);
  const showTransliteration = useLyricSettingsStore((state) => state.showTransliteration);
  const fontSize = useLyricSettingsStore((state) => state.fontSize);
  const lineHeight = useLyricSettingsStore((state) => state.lineHeight);
  const spacing = lyricSpacing(lineHeight, 40);
  const fontFamily = useLyricSettingsStore((state) => state.fontFamily);
  const fontWeight = useLyricSettingsStore((state) => state.fontWeight);
  const _opacity = useLyricSettingsStore((state) => state.opacity);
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

  const lyricsContainerRef = useRef<HTMLDivElement>(null);
  const lyricRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [offsetY, setOffsetY] = useState(0);
  const [containerHeight, setContainerHeight] = useState(0);
  const currentIndex = getCurrentLyricIndex(currentTime);

  const alignmentClass = useMemo(() => {
    switch (alignment) {
      case "left":
        return "items-start text-left";
      case "right":
        return "items-end text-right";
      default:
        return "items-center text-center";
    }
  }, [alignment]);

  const fontFamilyClass = useMemo(() => {
    switch (fontFamily) {
      case "serif":
        return "font-serif";
      case "cursive":
        return "font-mono";
      default:
        return "font-sans";
    }
  }, [fontFamily]);

  // 判断是否为纯音乐/超短曲目（<= 3 行）
  const isInstrumentalOrShort = useMemo(() => {
    return hasLyrics && lyrics.merged.length <= 3;
  }, [hasLyrics, lyrics.merged.length]);

  useEffect(() => {
    lyricRefs.current = lyricRefs.current.slice(0, lyrics.merged.length);
  }, [lyrics.merged]);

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

      setOffsetY(containerHeight / 2 - elementTop - elementHeight / 2);
    } else if (currentIndex === -1 || containerHeight === 0) {
      setOffsetY(0);
    }
  }, [currentIndex, lyrics.merged, containerHeight, lineHeight, isInstrumentalOrShort]);

  const scrollTransition = useMemo(
    () => ({
      type: "spring" as const,
      stiffness: 80,
      damping: 25,
      mass: 1,
      restDelta: 0.01,
    }),
    []
  );

  // 手机上歌词区只有两三行高，空状态只留一句话和两个按钮
  const isShortArea = containerHeight > 0 && containerHeight < 260;

  return (
    <div
      ref={lyricsContainerRef}
      className={`relative w-full h-full overflow-hidden ${isShortArea ? "px-2" : "px-8"}`}
      style={{
        maskImage: isInstrumentalOrShort
          ? "none"
          : "linear-gradient(to bottom, transparent 0%, black 15%, black 85%, transparent 100%)",
        WebkitMaskImage: isInstrumentalOrShort
          ? "none"
          : "linear-gradient(to bottom, transparent 0%, black 15%, black 85%, transparent 100%)",
      }}
    >
      {!hasLyrics ? (
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.35 }}
          className={`w-full h-full flex flex-col justify-center ${alignmentClass} sm:px-12 text-center`}
        >
          {!isShortArea && (
            <div className="mb-4 text-fg-tertiary">
              <Music2 className="w-6 h-6" />
            </div>
          )}
          <p className="text-body text-fg-tertiary mb-2">暂无同步歌词</p>
          {!isShortArea && (
            <>
              <p className="text-title font-semibold text-fg mb-2 tracking-tight">
                {currentSong?.title || "暂无歌词同步"}
              </p>
              <p className="text-body text-fg-secondary mb-6">
                {currentSong?.artist
                  ? `${currentSong.artist} 还没有可用歌词`
                  : "当前歌曲还没有可用歌词"}
              </p>
            </>
          )}
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => openPanel("lyricsSearch")}
              className="inline-flex items-center gap-2 px-5 py-2.5 whitespace-nowrap rounded-control bg-white/15 text-fg text-body font-medium hover:bg-white/20 transition-colors"
            >
              <Search className="w-4 h-4" />
              搜索歌词
            </button>
            <button
              type="button"
              onClick={() => openPanel("lyricsImport")}
              className="inline-flex items-center gap-2 px-5 py-2.5 whitespace-nowrap rounded-control text-fg-secondary text-body hover:text-fg hover:bg-white/[0.06] border border-line-strong transition-colors"
            >
              <FileText className="w-4 h-4" />
              手动导入
            </button>
          </div>
        </motion.div>
      ) : isInstrumentalOrShort ? (
        /* 纯音乐 / 短歌词（<= 3 行）高亮度居中卡片展示 */
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className="w-full h-full flex flex-col justify-center items-center text-center px-4"
        >
          {!isShortArea && <Music2 className="mb-6 w-7 h-7 text-fg-tertiary" />}

          <div className="space-y-4 max-w-lg">
            {lyrics.merged.map((lyric, idx) => {
              const isCurrent = idx === currentIndex || (currentIndex === -1 && idx === 0);
              return (
                <div key={`${lyric.time}-${idx}`} className="flex flex-col items-center">
                  <p
                    className={`${fontFamilyClass} tracking-tight transition-all duration-300`}
                    style={{
                      fontSize: isCurrent
                        ? `${Math.max(26, fontSize + 10)}px`
                        : `${Math.max(16, fontSize)}px`,
                      lineHeight: 1.3,
                      fontWeight: isCurrent ? Math.max(700, fontWeight) : 500,
                      color: isCurrent ? currentLineColor || "#ffffff" : "rgba(255,255,255,0.75)",
                      textShadow: isCurrent
                        ? "0 2px 14px rgba(0,0,0,0.7), 0 0 30px rgba(255,255,255,0.25)"
                        : "0 1px 8px rgba(0,0,0,0.5)",
                    }}
                  >
                    {lyric.original}
                  </p>

                  {isCurrent && (
                    <motion.div
                      layoutId="instrumentalUnderline"
                      className="mt-3 h-0.5 rounded-full bg-emphasis"
                      style={{ width: "48%" }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </motion.div>
      ) : (
        /* 标准长歌词滚动区（高对比度、清晰透亮） */
        <motion.div
          animate={{ y: offsetY }}
          transition={shouldReduceMotion ? { duration: 0 } : scrollTransition}
          className={`absolute top-0 left-0 right-0 flex flex-col ${alignmentClass} max-w-full mx-auto w-full`}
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
            const isNear = distance <= 3;

            // 优化非高亮行亮度：临近行保持 0.65~0.45 高清晰度，杜绝发暗看不清
            const targetOpacity = isCurrent
              ? 1.0
              : isNear
                ? Math.max(0.35, 0.65 - distance * 0.12)
                : 0.18;

            return (
              <motion.div
                key={`${lyric.time}-${idx}`}
                ref={(el) => {
                  lyricRefs.current[idx] = el;
                }}
                initial={false}
                animate={{
                  opacity: targetOpacity,
                  scale: isCurrent ? 1.04 : 1,
                  filter: isCurrent
                    ? "none"
                    : isNear
                      ? `blur(${Math.min(distance * 0.3, 1.5)}px)`
                      : "blur(2.5px)",
                }}
                transition={
                  shouldReduceMotion ? { duration: 0 } : { duration: 0.45, ease: "easeOut" }
                }
                data-lyric-line
                onClick={() => seekTo(lyric.time)}
                title="点击跳转至此句播放"
                className={`flex flex-col ${alignmentClass} transition-colors duration-300 cursor-pointer hover:opacity-95 active:scale-98`}
              >
                <p
                  className={`${fontFamilyClass} leading-snug tracking-tight`}
                  style={{
                    fontSize: isCurrent
                      ? `${Math.max(26, fontSize + 10)}px`
                      : `${Math.max(17, fontSize)}px`,
                    lineHeight: spacing.lineHeight,
                    fontWeight: isCurrent
                      ? Math.max(700, fontWeight)
                      : Math.max(500, fontWeight - 100),
                    color: isCurrent
                      ? currentLineColor || "#ffffff"
                      : inactiveLineColor || "rgba(255,255,255,0.65)",
                    textShadow: isCurrent
                      ? textShadow
                        ? `0 2px 14px rgba(0,0,0,0.7), 0 0 ${textShadowBlur}px ${textShadowColor || "rgba(255,255,255,0.25)"}`
                        : "0 2px 10px rgba(0,0,0,0.6)"
                      : "0 1px 6px rgba(0,0,0,0.4)",
                    WebkitTextStroke:
                      isCurrent && textStroke ? `${textStrokeWidth}px ${textStrokeColor}` : "none",
                  }}
                >
                  {lyric.original}
                  {isCurrent && (
                    <motion.span
                      aria-hidden="true"
                      className="mx-auto mt-2.5 block h-0.5 rounded-full"
                      initial={shouldReduceMotion ? false : { scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.4 }}
                      style={{
                        width: "52%",
                        transformOrigin:
                          alignment === "right"
                            ? "right"
                            : alignment === "left"
                              ? "left"
                              : "center",
                        background: currentLineColor || "#ffffff",
                        boxShadow: `0 0 10px ${currentLineColor || "#ffffff"}`,
                      }}
                    />
                  )}
                </p>

                {showTranslation && lyric.translation && (
                  <p
                    className={`${fontFamilyClass} mt-3.5 font-medium`}
                    style={{
                      fontSize: isCurrent
                        ? `${Math.max(16, fontSize)}px`
                        : `${Math.max(14, fontSize - 3)}px`,
                      lineHeight: 1.4,
                      color: isCurrent
                        ? translationColor || "rgba(255,255,255,0.9)"
                        : "rgba(255,255,255,0.55)",
                    }}
                  >
                    {lyric.translation}
                  </p>
                )}

                {showTransliteration && lyric.transliteration && (
                  <p
                    className={`${fontFamilyClass} mt-1.5 italic font-light`}
                    style={{
                      fontSize: isCurrent
                        ? `${Math.max(14, fontSize - 3)}px`
                        : `${Math.max(12, fontSize - 6)}px`,
                      lineHeight: 1.4,
                      color: isCurrent ? "rgba(255,255,255,0.8)" : "rgba(255,255,255,0.45)",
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
  );
};
