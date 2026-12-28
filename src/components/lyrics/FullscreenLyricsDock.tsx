"use client";

import React from "react";
import Image from "next/image";
import { Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { GlassProgressBar } from "@/components/shared/GlassProgressBar";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";
import { AudioEngine } from "@/lib/audio/AudioEngine";
import { useAudioStore } from "@/store/audioStore";
import { useLyricSettingsStore } from "@/store/lyricSettingsStore";
import { usePlayerStore } from "@/store/playerStore";

const DEFAULT_COVER_SRC = "/default-cover.svg";
const FOCUS_RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60";
const STEP_BUTTON = `p-2.5 rounded-full text-fg-secondary hover:text-fg hover:bg-white/10 transition-colors disabled:opacity-30 ${FOCUS_RING}`;

interface FullscreenLyricsDockProps {
  phone: boolean;
  /** 这首歌有译文才给开关 */
  hasTranslation: boolean;
}

export const FullscreenLyricsDock: React.FC<FullscreenLyricsDockProps> = ({
  phone,
  hasTranslation,
}) => {
  const currentSong = usePlayerStore((state) => state.currentSong);
  const isPlaying = usePlaybackClock((state) => state.isPlaying);
  const clockDuration = usePlaybackClock((state) => state.duration);
  const seekTo = useAudioStore((state) => state.seekTo);
  const nextSong = useAudioStore((state) => state.nextSong);
  const prevSong = useAudioStore((state) => state.prevSong);
  const togglePlaybackIntent = useAudioStore((state) => state.togglePlaybackIntent);
  const showTranslation = useLyricSettingsStore((state) => state.showTranslation);
  const setShowTranslation = useLyricSettingsStore((state) => state.setShowTranslation);

  const handleTogglePlay = () => {
    try {
      void AudioEngine.getInstance()
        .resume()
        .catch(() => undefined);
    } catch {
      // 能否出声由播放链路确认
    }
    togglePlaybackIntent();
  };

  return (
    <div className="mx-auto w-full max-w-5xl">
      <GlassProgressBar
        duration={clockDuration || currentSong?.duration || 0}
        onSeek={seekTo}
        disabled={!currentSong}
        loadingShimmer={false}
      />
      <div
        className={
          phone
            ? "flex flex-wrap items-center justify-between gap-y-1"
            : "grid grid-cols-[1fr_auto_1fr] items-center gap-6"
        }
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Image
            src={currentSong?.cover || DEFAULT_COVER_SRC}
            alt=""
            width={44}
            height={44}
            unoptimized
            className="h-11 w-11 shrink-0 rounded-control object-cover"
          />
          <div className="min-w-0">
            <h3 className="truncate text-subhead font-medium text-fg">
              {currentSong?.title || "未选择歌曲"}
            </h3>
            <p className="truncate text-body text-fg-secondary">{currentSong?.artist || ""}</p>
          </div>
        </div>

        <div
          className={`flex items-center justify-center gap-4 ${phone ? "order-last w-full" : ""}`}
        >
          <button
            type="button"
            aria-label="上一首"
            onClick={prevSong}
            disabled={!currentSong}
            className={STEP_BUTTON}
          >
            <SkipBack className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label={isPlaying ? "暂停" : "播放"}
            onClick={handleTogglePlay}
            disabled={!currentSong}
            className={`flex h-12 w-12 items-center justify-center rounded-full bg-emphasis text-emphasis-contrast transition-colors hover:bg-white/90 disabled:opacity-30 ${FOCUS_RING}`}
          >
            {isPlaying ? (
              <Pause className="h-5 w-5" fill="currentColor" />
            ) : (
              <Play className="ml-0.5 h-5 w-5" fill="currentColor" />
            )}
          </button>
          <button
            type="button"
            aria-label="下一首"
            onClick={nextSong}
            disabled={!currentSong}
            className={STEP_BUTTON}
          >
            <SkipForward className="h-5 w-5" />
          </button>
        </div>

        <div className="flex justify-end">
          {hasTranslation && (
            <button
              type="button"
              aria-label="显示译文"
              aria-pressed={showTranslation}
              title={showTranslation ? "隐藏译文" : "显示译文"}
              onClick={() => setShowTranslation(!showTranslation)}
              className={`h-9 w-9 rounded-control border text-subhead transition-colors ${FOCUS_RING} ${
                showTranslation
                  ? "border-transparent bg-emphasis font-semibold text-emphasis-contrast"
                  : "border-line-strong text-fg-secondary hover:bg-white/10 hover:text-fg"
              }`}
            >
              译
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
