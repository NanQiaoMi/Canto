"use client";

import React, { useState } from "react";
import Link from "next/link";
import { PaperLyrics } from "@/components/paper/PaperLyrics";
import { Sleeve } from "@/components/paper/Sleeve";
import { AppleAudioSourceIndicator } from "@/components/player/AppleAudioSourceIndicator";
import { PanelErrorBoundary } from "@/components/shared/PanelErrorBoundary";
import { GlassRadarWidget } from "@/components/widgets/GlassRadarWidget";
import { MusicBackstory } from "@/components/widgets/MusicBackstory";
import { useLoopMode } from "@/hooks/useLoopMode";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";
import { useShownSong } from "@/hooks/useShownSong";
import { useViewportSize } from "@/hooks/useViewportSize";
import { describePlaybackError } from "@/lib/audio/describePlaybackError";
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
        <button type="button" onClick={() => window.location.reload()}>
          重试
        </button>
      )}
      <button type="button" onClick={clearError}>
        关闭
      </button>
    </div>
  );
}

/** 播放页：左边是印着封面颜色的色块，右边是纸和歌词。播放控制在共用的底栏。 */
export function PlayerStage() {
  const song = useShownSong();
  const isPlaying = usePlaybackClock((state) => state.isPlaying);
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
  const [showMore, setShowMore] = useState(false);

  const currentSize = (width < PHONE_WIDTH ? 28 : 34) * (lyricSize / DEFAULT_LYRIC_SIZE);

  return (
    <div className={styles.player}>
      <div className={styles.field} aria-hidden="true" />
      <Sleeve
        cover={song?.cover}
        title={song?.title ?? "未选择歌曲"}
        isPlaying={isPlaying}
        className={styles.sleeve}
      />

      <div className={styles.meta}>
        <div className={styles.names}>
          <h1>{song?.title ?? "还没有播放歌曲"}</h1>
          {song ? (
            <>
              <p>{(song.artist || "未知歌手").replace(/;/g, "、")}</p>
              {song.album && <p className={styles.album}>{song.album}</p>}
              <AppleAudioSourceIndicator className={styles.quality} />
            </>
          ) : (
            <Link href="/data-manager" className={styles.pick}>
              去曲库选一首
            </Link>
          )}
        </div>

        {song && (
          <div className={styles.actions} data-more={showMore || undefined}>
            <button type="button" aria-pressed={isFavorite} onClick={() => toggleFavorite(song)}>
              {isFavorite ? "已喜欢" : "喜欢"}
            </button>
            <button type="button" onClick={() => setFullscreenLyrics(true)}>
              全屏歌词
            </button>
            <button type="button" onClick={() => setCurrentView("visualization")}>
              可视化
            </button>
            <button type="button" onClick={() => openPanel("eq")}>
              均衡器
            </button>
            <button
              type="button"
              aria-expanded={showMore}
              onClick={() => setShowMore((open) => !open)}
            >
              {showMore ? "收起" : "更多"}
            </button>
            {showMore && (
              <div className={styles.more}>
                <button type="button" onClick={() => openPanel("share")}>
                  歌词海报
                </button>
                <PanelErrorBoundary panelName="Player Widgets" silent>
                  <GlassRadarWidget />
                  <MusicBackstory />
                </PanelErrorBoundary>
                <button type="button" onClick={loop.cycle} className={styles.phoneOnly}>
                  {loop.label}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => openPanel("lyricSettings")}
        className={styles.lyricSettings}
      >
        歌词设置
      </button>
      {/* 点空白处进全屏；点歌词行只跳转，点按钮只做按钮的事 */}
      <div
        data-testid="player-lyrics-area"
        className={styles.lyrics}
        title="点空白处进入全屏歌词"
        onClick={(event) => {
          if (!(event.target as Element).closest("button")) setFullscreenLyrics(true);
        }}
      >
        <PaperLyrics key={song?.id} song={song} fontSize={currentSize} />
      </div>

      <PlaybackErrorStrip />
    </div>
  );
}
