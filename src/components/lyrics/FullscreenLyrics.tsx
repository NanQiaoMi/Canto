"use client";

import React, { useEffect, useRef, useState } from "react";
import { formatArtist } from "@/lib/library/artistName";
import { EngravedDisc } from "@/components/paper/EngravedDisc";
import { PaperLyrics } from "@/components/paper/PaperLyrics";
import { PaperProgress, PaperTime } from "@/components/paper/PaperProgress";
import { Transport } from "@/components/paper/PlayBar";
import { useBilingualLyricParser } from "@/hooks/useBilingualLyricParser";
import { useGroove } from "@/hooks/useGroove";
import { useIdleHide } from "@/hooks/useIdleHide";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";
import { useShownSong } from "@/hooks/useShownSong";
import { useViewportSize } from "@/hooks/useViewportSize";
import { isScrubbing } from "@/lib/disc/scrub";
import { computeFullscreenLyricSize } from "@/lib/lyrics/lyricLayout";
import {
  POSTER_LINES_MAX,
  linesForPoster,
  posterLines,
  textOfPicked,
} from "@/lib/lyrics/pickedLines";
import { isAnyPanelOpen } from "@/store/actions/shellActions";
import { toast } from "@/store/actions/uiActions";
import { useLyricSettingsStore } from "@/store/lyricSettingsStore";
import { usePanelStore } from "@/store/panelStore";
import { GrooveRings } from "./GrooveRings";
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

  const openPanel = usePanelStore((state) => state.openPanel);

  const { lyrics, hasLyrics, hasTranslation } = useBilingualLyricParser(
    song?.lyrics ?? "",
    song?.translationLyrics ?? "",
    song?.transliterationLyrics ?? ""
  );

  // 没有歌词但本机有声音的歌，画一圈一圈的响度；网上的歌多半没有音频，先不占着位置等
  const bareSong = song && !hasLyrics ? song : null;
  const groove = useGroove(bareSong?.id ?? null);
  const hasRings =
    bareSong !== null && (groove ? typeof groove !== "string" : bareSong.source === "local");

  const [showSettings, setShowSettings] = useState(false);
  const [showHint, setShowHint] = useState(true);
  // 记着是哪首歌的：换了歌，选到一半的自然作废
  const [picking, setPicking] = useState<{ songId: string; lines: ReadonlySet<number> } | null>(
    null
  );
  const picked = picking && picking.songId === song?.id ? picking.lines : null;
  const isPicking = picked !== null;
  const stopPicking = () => setPicking(null);
  const controlsHidden = useIdleHide(!isPlaying || showSettings || isPicking);
  // 触屏上控件隐藏时，点空白处先叫出控件，不直接退出
  const tapOnlyWakes = useRef(false);
  const lastJumpAt = useRef(-Infinity);

  useEffect(() => {
    const timer = setTimeout(() => setShowHint(false), HINT_MS);
    return () => clearTimeout(timer);
  }, []);

  // Esc 每次只退一层：先收设置，再停下选句，再退出全屏歌词。捕获阶段截断，免得又被全局快捷键拿去返回首页
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      if (isScrubbing()) return;
      if (showSettings) setShowSettings(false);
      else if (isAnyPanelOpen()) return;
      else if (isPicking) setPicking(null);
      else onClose();
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [onClose, showSettings, isPicking]);

  const togglePicked = (index: number) => {
    setPicking((now) => {
      if (!now) return now;
      const lines = new Set(now.lines);
      if (!lines.delete(index)) lines.add(index);
      return { ...now, lines };
    });
  };
  const copyPicked = async () => {
    if (!picked) return;
    try {
      await navigator.clipboard.writeText(textOfPicked(lyrics.merged, picked, showTranslation));
      toast.success(`复制了 ${picked.size} 句`);
      stopPicking();
    } catch {
      toast.error("没复制成，再试一次");
    }
  };
  const makePoster = () => {
    if (!song || !picked) return;
    const lines = linesForPoster(lyrics.merged, picked);
    if (lines.length > POSTER_LINES_MAX) {
      toast.info(`海报最多放 ${POSTER_LINES_MAX} 句，先放下几句`);
      return;
    }
    posterLines.set({ songId: song.id, lines });
    stopPicking();
    openPanel("share");
  };

  const handleLyricsClick = (event: React.MouseEvent) => {
    const target = event.target as Element;
    // 选到一半点空了，不能整个退出去
    if (isPicking) return;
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
              <EngravedDisc song={song} stage full className={styles.disc} />
            </div>
          )}
          <div
            data-testid="fullscreen-lyrics-area"
            data-fly="lyrics"
            data-rings={hasRings || undefined}
            className={styles.lyrics}
            onClick={handleLyricsClick}
          >
            {hasRings ? (
              <GrooveRings
                key={bareSong.id}
                songId={bareSong.id}
                groove={typeof groove === "string" ? null : groove}
                ignoresTap={() => tapOnlyWakes.current}
              />
            ) : (
              <PaperLyrics
                key={song?.id}
                song={song}
                fontSize={computeFullscreenLyricSize(
                  viewport.width * (hasRecord ? LYRIC_SHARE : 1),
                  viewport.height,
                  lyricSize
                )}
                emptyHint="点空白处退出"
                picking={picked ? { picked, onToggle: togglePicked } : undefined}
              />
            )}
          </div>

          <div
            data-keep-visible
            data-fly="lyrics-head"
            className={`${styles.head} ${styles.controls}`}
          >
            {picked ? (
              <>
                <div className={styles.words}>
                  <button
                    type="button"
                    disabled={picked.size === 0}
                    onClick={() => void copyPicked()}
                    className="word-line"
                  >
                    {picked.size > 0 ? `复制 ${picked.size} 句` : "复制"}
                  </button>
                  <button
                    type="button"
                    disabled={picked.size === 0}
                    onClick={makePoster}
                    className="word-line"
                  >
                    做成海报
                  </button>
                </div>
                {picked.size === 0 && <p>点一句选上，再点一次放下</p>}
                <button type="button" onClick={stopPicking} className="word-line">
                  取消
                </button>
              </>
            ) : (
              <>
                <div className={styles.words}>
                  {hasRings ? (
                    <>
                      <span>
                        <span className={styles.wide}>这首歌</span>还没有歌词
                      </span>
                      <button
                        type="button"
                        onClick={() => openPanel("lyricsSearch")}
                        className="word-line"
                      >
                        搜索歌词
                      </button>
                      <button
                        type="button"
                        onClick={() => openPanel("lyricsImport")}
                        className="word-line"
                      >
                        手动导入
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowSettings(true)}
                      className="word-line"
                    >
                      歌词设置
                    </button>
                  )}
                  {song && hasLyrics && (
                    <button
                      type="button"
                      onClick={() => setPicking({ songId: song.id, lines: new Set() })}
                      className="word-line"
                    >
                      选几句
                    </button>
                  )}
                </div>
                {/* 只有一句“还没有歌词”时，那里已经写着怎么退出 */}
                {showHint && hasLyrics && <p>点歌词跳转，点空白处退出</p>}
                {showHint && hasRings && groove && <p>点线跳转，点空白处退出</p>}
                <button
                  type="button"
                  aria-label="退出全屏歌词"
                  onClick={onClose}
                  className="word-line"
                >
                  退出
                </button>
              </>
            )}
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
                <span>{song && formatArtist(song.artist)}</span>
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
