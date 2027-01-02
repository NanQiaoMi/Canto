"use client";

import React, { useEffect, useRef, useState } from "react";
import { albumBeside } from "@/lib/library/albumName";
import { formatArtist } from "@/lib/library/artistName";
import Link from "next/link";
import { EngravedDisc } from "@/components/paper/EngravedDisc";
import { HeartMark } from "@/components/paper/HeartMark";
import { AppleAudioSourceIndicator } from "@/components/player/AppleAudioSourceIndicator";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { PlayerLyrics } from "@/components/player/PlayerLyrics";
import { PanelErrorBoundary } from "@/components/shared/PanelErrorBoundary";
import { MoodMark } from "@/components/widgets/MoodMark";
import { MusicBackstory } from "@/components/widgets/MusicBackstory";
import { useCoverSwipe } from "@/hooks/useCoverSwipe";
import { useLoopMode } from "@/hooks/useLoopMode";
import { useLoopPicking } from "@/hooks/useLoopPicking";
import { useLoopPiece } from "@/hooks/useLoopPiece";
import { useShownSong } from "@/hooks/useShownSong";
import { useViewportSize } from "@/hooks/useViewportSize";
import { describePlaybackError } from "@/lib/audio/describePlaybackError";
import { preloadStage } from "@/lib/visualization/stageLoader";
import { visualPack } from "@/lib/visualization/visualPack";
import { useAudioStore } from "@/store/audioStore";
import { useFavoritesStore } from "@/store/favoritesStore";
import { useLyricSettingsStore } from "@/store/lyricSettingsStore";
import { usePanelStore } from "@/store/panelStore";
import { useUiShellStore } from "@/store/uiShellStore";
import styles from "./PlayerStage.module.css";

const PHONE_WIDTH = 760;
const DEFAULT_LYRIC_SIZE = 16;

function PlaybackErrorStrip() {
  const error = useAudioStore((state) => state.error);
  const clearError = useAudioStore((state) => state.clearError);
  if (!error) return null;
  return (
    <div role="alert" className={styles.error}>
      <p>{describePlaybackError(error)}</p>
      {error.type === "network" && (
        <button type="button" onClick={() => window.location.reload()} className="word-line">
          重试
        </button>
      )}
      <button type="button" onClick={clearError} className="word-line">
        关闭
      </button>
    </div>
  );
}

/** 播放页：左边是色块和这首歌的唱片，右边是纸和歌词。播放控制在共用的底栏。 */
export function PlayerStage() {
  const song = useShownSong();
  const { width } = useViewportSize();
  const lyricSize = useLyricSettingsStore((state) => state.fontSize);
  const setCurrentView = useUiShellStore((state) => state.setCurrentView);
  const setFullscreenLyrics = useUiShellStore((state) => state.setFullscreenLyrics);
  const openPanel = usePanelStore((state) => state.openPanel);
  const isFavorite = useFavoritesStore((state) =>
    song ? state.favorites.some((item) => item.id === song.id) : false
  );
  const toggleFavorite = useFavoritesStore((state) => state.toggleFavorite);
  const loop = useLoopMode();
  const coverRef = useRef<HTMLSpanElement>(null);
  useCoverSwipe(coverRef, song?.id);
  const [showMore, setShowMore] = useState(false);
  const hasVisuals = visualPack.use();

  const picking = useLoopPicking(song?.id);
  const isLooping = useLoopPiece(song?.id) !== null;
  const canPick = song !== null && !picking.isOn && !isLooping;
  const pickRef = useRef<HTMLButtonElement>(null);
  // 取消以后，焦点回到「循环一段」
  const couldPick = useRef(canPick);
  useEffect(() => {
    if (canPick && !couldPick.current && document.activeElement === document.body)
      pickRef.current?.focus({ preventScroll: true });
    couldPick.current = canPick;
  }, [canPick]);

  const currentSize = (width < PHONE_WIDTH ? 28 : 34) * (lyricSize / DEFAULT_LYRIC_SIZE);

  return (
    <div className={styles.player}>
      <div data-fly="field" className={styles.field} aria-hidden="true" />
      {song && (
        <div data-fly="disc" className={styles.disc}>
          <EngravedDisc song={song} label={`${song.title}的唱片`} stage className={styles.fill} />
        </div>
      )}

      <div data-fly="player-side" className={styles.meta}>
        {song && (
          <span key={song.id} ref={coverRef} data-fly="cover" className={styles.cover}>
            <CoverImage
              src={song.cover}
              alt={song.title}
              sizes="104px"
              priority
              className="object-cover"
            />
          </span>
        )}
        <div className={styles.names}>
          <h1 data-fly="title">{song?.title ?? "还没有播放歌曲"}</h1>
          {song ? (
            <>
              <p>{formatArtist(song.artist)}</p>
              {albumBeside(song) && <p className={styles.album}>{albumBeside(song)}</p>}
              <AppleAudioSourceIndicator className={styles.quality} />
            </>
          ) : (
            <Link href="/data-manager" className={`word-line ${styles.pick}`}>
              去曲库选一首
            </Link>
          )}
        </div>

        {song && (
          <div className={styles.actions} data-more={showMore || undefined}>
            <button
              type="button"
              aria-pressed={isFavorite}
              onClick={() => toggleFavorite(song)}
              className={`word-line ${styles.like}`}
            >
              <HeartMark key={song.id} isOn={isFavorite} size={14} />
              {isFavorite ? "已喜欢" : "喜欢"}
            </button>
            <button type="button" onClick={() => setFullscreenLyrics(true)} className="word-line">
              全屏歌词
            </button>
            {hasVisuals && (
              <button
                type="button"
                onPointerEnter={preloadStage}
                onFocus={preloadStage}
                onClick={() => setCurrentView("visualization")}
                className="word-line"
              >
                可视化
              </button>
            )}
            <button type="button" onClick={() => openPanel("eq")} className="word-line">
              均衡器
            </button>
            <button
              type="button"
              aria-expanded={showMore}
              className="word-line"
              onClick={() => setShowMore((open) => !open)}
            >
              {showMore ? "收起" : "更多"}
            </button>
            {showMore && (
              <div className={styles.more}>
                <button type="button" onClick={() => openPanel("share")} className="word-line">
                  歌词海报
                </button>
                <PanelErrorBoundary panelName="Player Widgets" silent>
                  <MoodMark />
                  <MusicBackstory />
                </PanelErrorBoundary>
                <button
                  type="button"
                  onClick={loop.cycle}
                  className={`word-line ${styles.phoneOnly}`}
                >
                  {loop.label}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div data-fly="lyric-settings" className={styles.tools}>
        {canPick && (
          <button ref={pickRef} type="button" onClick={picking.begin} className="word-line">
            循环一段
          </button>
        )}
        <button type="button" onClick={() => openPanel("lyricSettings")} className="word-line">
          歌词设置
        </button>
      </div>
      {/* 点空白处进全屏；点歌词行只跳转，点按钮只做按钮的事 */}
      <div
        data-testid="player-lyrics-area"
        data-fly="lyrics"
        className={styles.lyrics}
        title={picking.isOn ? undefined : "点空白处进入全屏歌词"}
        onClick={(event) => {
          // 选到一半点空了，不能跳走
          if (picking.isOn) return;
          if (!(event.target as Element).closest("button, [role=slider], [data-stay]"))
            setFullscreenLyrics(true);
        }}
      >
        <PlayerLyrics key={song?.id} song={song} fontSize={currentSize} picking={picking} />
      </div>

      <PlaybackErrorStrip />
    </div>
  );
}
