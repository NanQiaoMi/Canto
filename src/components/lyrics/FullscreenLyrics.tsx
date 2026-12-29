"use client";

import React, { useEffect, useRef, useState } from "react";
import { EngravedDisc } from "@/components/paper/EngravedDisc";
import { PaperLyrics } from "@/components/paper/PaperLyrics";
import { PaperProgress, PaperTime } from "@/components/paper/PaperProgress";
import { Transport } from "@/components/paper/PlayBar";
import { useBilingualLyricParser } from "@/hooks/useBilingualLyricParser";
import { useIdleHide } from "@/hooks/useIdleHide";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";
import { useShownSong } from "@/hooks/useShownSong";
import { useViewportSize } from "@/hooks/useViewportSize";
import { computeFullscreenLyricSize } from "@/lib/lyrics/lyricLayout";
import { isAnyPanelOpen } from "@/store/actions/shellActions";
import { useLyricSettingsStore } from "@/store/lyricSettingsStore";
import { LyricSettingsPanel } from "./LyricSettingsPanel";
import styles from "./FullscreenLyrics.module.css";

/** 点了一句之后的短时间内，第二下多半是双击，不当成退出 */
const CLICK_DELAY = 300;
const HINT_MS = 3000;
/** 够宽才放得下右边的唱片，歌词用剩下的宽度 */
const RECORD_MIN_WIDTH = 1100;
const LYRIC_SHARE = 0.74;

/** 全屏歌词：整屏一种封面颜色，左边墨色大字，右边切进来这首歌的唱片。 */
export function FullscreenLyrics({ onClose }: { onClose: () => void }) {
  const song = useShownSong();
  const isPlaying = usePlaybackClock((state) => state.isPlaying);
  const viewport = useViewportSize();
  const hasRecord =
    song !== null && viewport.width >= RECORD_MIN_WIDTH && viewport.width > viewport.height;
  const lyricSize = useLyricSettingsStore((state) => state.fontSize);
  const showTranslation = useLyricSettingsStore((state) => state.showTranslation);
  const setShowTranslation = useLyricSettingsStore((state) => state.setShowTranslation);

  const { hasTranslation } = useBilingualLyricParser(
    song?.lyrics ?? "",
    song?.translationLyrics ?? "",
    song?.transliterationLyrics ?? ""
  );

  const [showSettings, setShowSettings] = useState(false);
  const [showHint, setShowHint] = useState(true);
  const controlsHidden = useIdleHide(!isPlaying || showSettings);
  // 触屏上控件隐藏时，点空白处先叫出控件，不直接退出
  const tapOnlyWakes = useRef(false);
  const lastJumpAt = useRef(-Infinity);

  useEffect(() => {
    const timer = setTimeout(() => setShowHint(false), HINT_MS);
    return () => clearTimeout(timer);
  }, []);

  // Esc 每次只退一层：先收设置，再退出全屏歌词。捕获阶段截断，免得又被全局快捷键拿去返回首页
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      if (showSettings) setShowSettings(false);
      else if (isAnyPanelOpen()) return;
      else onClose();
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [onClose, showSettings]);

  const handleLyricsClick = (event: React.MouseEvent) => {
    const target = event.target as Element;
    if (target.closest("[data-lyric-line]")) {
      lastJumpAt.current = event.timeStamp;
      return;
    }
    if (target.closest("button") || tapOnlyWakes.current) return;
    if (event.timeStamp - lastJumpAt.current < CLICK_DELAY) return;
    onClose();
  };

  return (
    <>
      <div
        data-testid="fullscreen-lyrics"
        data-idle={controlsHidden || undefined}
        data-fly="field"
        data-fly-top
        className={`paper ${styles.screen}`}
        onPointerDownCapture={(event) => {
          tapOnlyWakes.current = controlsHidden && event.pointerType !== "mouse";
        }}
      >
        <div className={styles.inked} data-record={hasRecord || undefined}>
          {hasRecord && (
            <div data-fly="disc" className={styles.record} onClick={handleLyricsClick}>
              <EngravedDisc id={song.id} cover={song.cover} stage full className={styles.disc} />
            </div>
          )}
          <div
            data-testid="fullscreen-lyrics-area"
            data-fly="lyrics"
            className={styles.lyrics}
            onClick={handleLyricsClick}
          >
            <PaperLyrics
              key={song?.id}
              song={song}
              fontSize={computeFullscreenLyricSize(
                viewport.width * (hasRecord ? LYRIC_SHARE : 1),
                viewport.height,
                lyricSize
              )}
              emptyHint="点空白处退出"
            />
          </div>

          <div
            data-keep-visible
            data-fly="lyrics-head"
            className={`${styles.head} ${styles.controls}`}
          >
            <button type="button" onClick={() => setShowSettings(true)} className="word-line">
              歌词设置
            </button>
            {showHint && <p>点歌词跳转，点空白处退出</p>}
            <button type="button" aria-label="退出全屏歌词" onClick={onClose} className="word-line">
              退出
            </button>
          </div>

          <div
            data-keep-visible
            data-fly="lyrics-foot"
            className={`${styles.foot} ${styles.controls}`}
          >
            <PaperProgress />
            <div className={styles.row}>
              <p className={styles.song}>
                <b>{song?.title ?? "未选择歌曲"}</b>
                <span>{song?.artist?.replace(/;/g, "、")}</span>
              </p>
              <Transport />
              <div className={styles.end}>
                <PaperTime className={styles.time} />
                {hasTranslation && (
                  <button
                    type="button"
                    aria-label="显示译文"
                    aria-pressed={showTranslation}
                    title={showTranslation ? "隐藏译文" : "显示译文"}
                    onClick={() => setShowTranslation(!showTranslation)}
                  >
                    译
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <LyricSettingsPanel isOpen={showSettings} onClose={() => setShowSettings(false)} />
    </>
  );
}
