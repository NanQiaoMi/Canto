"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useBilingualLyricParser } from "@/hooks/useBilingualLyricParser";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";
import {
  INACTIVE_LINE_SCALE,
  lyricAlignClass,
  lyricFontClass,
  lyricSpacing,
  printedLyricColor,
} from "@/lib/lyrics/lyricLayout";
import { useAudioStore } from "@/store/audioStore";
import { useLyricSettingsStore } from "@/store/lyricSettingsStore";
import { usePanelStore } from "@/store/panelStore";
import { usePlayerStore } from "@/store/playerStore";
import type { Song } from "@/types/song";
import { EmptyArt } from "@/components/paper/EmptyArt";
import styles from "./PaperLyrics.module.css";

/** 三行以内多半是“纯音乐，请欣赏”，整段居中摆着就好，不滚动 */
const SHORT_LINES = 3;
/** 当前句停在略高于正中的位置 */
const ANCHOR = 0.46;

export interface PaperLyricsProps {
  /** 画面上的歌（换歌动画期间可能比正在放的慢半拍） */
  song: Song | null;
  /** 当前句字号；其余句子整体缩小，不改字号，免得切句时重新折行 */
  fontSize: number;
  emptyHint?: string;
  /** 有歌但没有歌词时，换成别的内容 */
  noLyrics?: React.ReactNode;
  /** 正在选句：点一句是选上或放下，不跳转，歌词也停下来由人自己翻 */
  picking?: { picked: ReadonlySet<number>; onToggle: (index: number) => void };
}

/** 播放页与全屏歌词共用的滚动歌词。点一句跳到那一句；点空白处由外层决定做什么。 */
export function PaperLyrics({ song, fontSize, emptyHint, noLyrics, picking }: PaperLyricsProps) {
  const seekTo = useAudioStore((state) => state.seekTo);
  const openPanel = usePanelStore((state) => state.openPanel);
  const isLive = usePlayerStore((state) => state.currentSong?.id === song?.id);
  const showTranslation = useLyricSettingsStore((state) => state.showTranslation);
  const showTransliteration = useLyricSettingsStore((state) => state.showTransliteration);
  const lineHeight = useLyricSettingsStore((state) => state.lineHeight);
  const fontFamily = useLyricSettingsStore((state) => state.fontFamily);
  const fontWeight = useLyricSettingsStore((state) => state.fontWeight);
  const alignment = useLyricSettingsStore((state) => state.alignment);
  const activeColor = printedLyricColor(useLyricSettingsStore((state) => state.currentLineColor));
  const restColor = printedLyricColor(useLyricSettingsStore((state) => state.inactiveLineColor));
  const subColor = printedLyricColor(useLyricSettingsStore((state) => state.translationColor));
  const textShadow = useLyricSettingsStore((state) => state.textShadow);
  const shadowColor = useLyricSettingsStore((state) => state.textShadowColor);
  const shadowBlur = useLyricSettingsStore((state) => state.textShadowBlur);
  const textStroke = useLyricSettingsStore((state) => state.textStroke);
  const strokeColor = useLyricSettingsStore((state) => state.textStrokeColor);
  const strokeWidth = useLyricSettingsStore((state) => state.textStrokeWidth);

  const { lyrics, getCurrentLyricIndex, hasLyrics } = useBilingualLyricParser(
    song?.lyrics ?? "",
    song?.translationLyrics ?? "",
    song?.transliterationLyrics ?? ""
  );
  const lines = lyrics.merged;
  // 只订阅「第几句」，不跟着时间每秒重绘
  const liveIndex = usePlaybackClock((state) => getCurrentLyricIndex(state.currentTime));
  // 声音已经换歌、画面还没换的那一瞬间，停在原来那句，别跳回开头
  const [heldIndex, setHeldIndex] = useState(liveIndex);
  if (isLive && heldIndex !== liveIndex) setHeldIndex(liveIndex);
  const isPicking = picking !== undefined;
  const isShort = lines.length <= SHORT_LINES;
  const index = isShort ? Math.max(0, heldIndex) : heldIndex;

  const boxRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const isPlaced = useRef(false);
  const place = useCallback(() => {
    const box = boxRef.current;
    const list = listRef.current;
    if (!box || !list) return;
    const line = list.children[Math.max(0, index)] as HTMLElement | undefined;
    const y = isShort
      ? (box.clientHeight - list.offsetHeight) / 2
      : box.clientHeight * ANCHOR - (line ? line.offsetTop + line.offsetHeight / 2 : 0);
    const transform = `translateY(${Math.round(y)}px)`;
    if (!isPlaced.current) {
      // 刚打开时直接停在当前句，不从开头滑过来
      isPlaced.current = true;
      list.style.transition = "none";
      list.style.transform = transform;
      void list.offsetHeight;
      list.style.transition = "";
      return;
    }
    list.style.transform = transform;
  }, [index, isShort]);

  useLayoutEffect(() => {
    if (!isPicking) place();
  }, [place, lines, isPicking]);

  // 开始选句：换成能自己滚动的列表，停在刚才看的地方；选完直接回到当前句
  const startIndex = useRef(0);
  useLayoutEffect(() => {
    startIndex.current = Math.max(0, index);
  });
  useLayoutEffect(() => {
    const box = boxRef.current;
    const list = listRef.current;
    if (!isPicking || !box || !list) return;
    const line = list.children[startIndex.current] as HTMLElement | undefined;
    isPlaced.current = false;
    list.style.transform = "";
    if (line) {
      box.scrollTop = line.offsetTop + line.offsetHeight / 2 - box.clientHeight * ANCHOR;
      line.focus({ preventScroll: true });
    }
    return () => {
      box.scrollTop = 0;
    };
  }, [isPicking]);
  // 译文开关、字号、窗口变化都会改变高度，跟着重新对位
  useEffect(() => {
    if (isPicking) return;
    const observer = new ResizeObserver(place);
    if (boxRef.current) observer.observe(boxRef.current);
    if (listRef.current) observer.observe(listRef.current);
    return () => observer.disconnect();
  }, [place, lines, isPicking]);

  const align = lyricAlignClass(alignment);

  if (!hasLyrics && song && noLyrics) return noLyrics;
  if (!hasLyrics) {
    return (
      <div className={styles.empty}>
        <EmptyArt kind={song ? "broken" : "record"} className={styles.emptyArt} />
        <p>{song ? "这首歌还没有歌词" : "还没有播放歌曲"}</p>
        {!song && <small>在曲库里点一首歌，歌词就会跟着走。</small>}
        {song && (
          <div>
            <button type="button" onClick={() => openPanel("lyricsSearch")} className="word-line">
              搜索歌词
            </button>
            <button type="button" onClick={() => openPanel("lyricsImport")} className="word-line">
              手动导入
            </button>
          </div>
        )}
        {emptyHint && <small>{emptyHint}</small>}
      </div>
    );
  }

  const spacing = lyricSpacing(lineHeight, fontSize * 0.2);
  return (
    <div
      ref={boxRef}
      className={`${styles.box} ${lyricFontClass(fontFamily)}`}
      data-short={isShort || undefined}
      data-picking={isPicking || undefined}
      data-list={isPicking || undefined}
    >
      <div
        ref={listRef}
        className={`${styles.list} ${align}`}
        style={{ gap: spacing.gap, fontSize, lineHeight: spacing.lineHeight, fontWeight }}
      >
        {lines.map((line, i) => {
          const isActive = i === index;
          const isPicked = picking?.picked.has(i) ?? false;
          return (
            <button
              key={`${line.time}-${i}`}
              type="button"
              tabIndex={isPicking && i === Math.max(0, index) ? 0 : -1}
              aria-pressed={isPicking ? isPicked : undefined}
              data-list-row={isPicking ? "" : undefined}
              data-lyric-line
              data-active={isActive}
              data-fly={isActive ? "line" : undefined}
              title={isPicking ? undefined : "跳到这一句"}
              onClick={() => (picking ? picking.onToggle(i) : seekTo(line.time))}
              className={`${styles.line} ${align}`}
              style={{
                transform: isActive ? undefined : `scale(${INACTIVE_LINE_SCALE})`,
                transformOrigin: alignment,
                color: isPicked ? undefined : isActive ? activeColor : restColor,
                // 投影是给彩色字衬底用的；默认的墨色字印在纸上，不需要
                textShadow:
                  isActive && !isPicked && activeColor && textShadow
                    ? `0 0 ${shadowBlur}px ${shadowColor}`
                    : undefined,
                WebkitTextStroke:
                  isActive && textStroke ? `${strokeWidth}px ${strokeColor}` : undefined,
              }}
            >
              <span>{line.original}</span>
              {showTranslation && line.translation && (
                <small style={{ color: isActive && !isPicked ? subColor : undefined }}>
                  {line.translation}
                </small>
              )}
              {showTransliteration && line.transliteration && <small>{line.transliteration}</small>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
