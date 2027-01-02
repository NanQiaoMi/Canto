"use client";

import React, { useRef, useState } from "react";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import { scrubTime } from "@/lib/disc/scrub";
import { useLoopPiece } from "@/hooks/useLoopPiece";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";
import { jumpTo } from "@/store/actions/loopActions";
import { formatTime } from "@/utils/formatTime";
import { ProgressPeek } from "./ProgressPeek";
import styles from "./PaperProgress.module.css";

/** 时间单独订阅：每秒多次的更新只重画进度条和时间，不牵动整条播放条。 */
export function usePlaybackProgress(): { currentTime: number; duration: number } {
  const clockTime = usePlaybackClock((state) => state.currentTime);
  const clockDuration = usePlaybackClock((state) => state.duration);
  const playerTime = usePlayerStore((state) => state.currentTime);
  const playerDuration = usePlayerStore((state) => state.duration);
  const songDuration = usePlayerStore((state) => state.currentSong?.duration);
  const raw = clockDuration || songDuration || playerDuration || 0;
  const duration = Number.isFinite(raw) && raw > 0 ? raw : 0;
  const time = clockTime || playerTime;
  const safeTime = Number.isFinite(time) ? Math.max(0, time) : 0;
  return { currentTime: duration > 0 ? Math.min(safeTime, duration) : safeTime, duration };
}

export interface PaperProgressProps {
  className?: string;
}

/** 粗横线进度条，来自开屏字标下面那条线。拖动时只移动横线，松手才跳转。正在循环的那一段立两根短线。 */
export function PaperProgress({ className = "" }: PaperProgressProps) {
  const { currentTime, duration } = usePlaybackProgress();
  const seekTo = useAudioStore((state) => state.seekTo);
  const songId = usePlayerStore((state) => state.currentSong?.id);
  const loop = useLoopPiece(songId);
  const dragging = useRef(false);
  const [dragValue, setDragValue] = useState<number | null>(null);
  /** 鼠标停着的那个时间点 */
  const [hoverValue, setHoverValue] = useState<number | null>(null);

  // 正拨着唱片：横线跟着手走
  const scrub = scrubTime.use();
  const value = dragValue ?? scrub ?? currentTime;
  const percent = (seconds: number) =>
    duration > 0 ? Math.max(0, Math.min(100, (seconds / duration) * 100)) : 0;

  // 循环时从这一段的开头印起；还没放到这一段，就照旧从头印
  const start = loop && value >= loop.a ? loop.a : 0;

  const peek = duration > 0 ? (dragValue ?? scrub ?? hoverValue) : null;

  const release = () => {
    if (!dragging.current) return;
    dragging.current = false;
    if (dragValue !== null) jumpTo(dragValue);
    setDragValue(null);
  };

  return (
    <div className={`${styles.bar} ${className}`} data-disabled={duration <= 0 || undefined}>
      <div className={styles.track}>
        {loop && (
          <span
            data-testid="loop-piece"
            className={styles.piece}
            style={{ left: `${percent(loop.a)}%`, right: `${100 - percent(loop.b)}%` }}
          />
        )}
        <div
          className={styles.fill}
          style={{ left: `${percent(start)}%`, width: `${percent(value) - percent(start)}%` }}
        />
      </div>
      {peek !== null && <ProgressPeek time={peek} percent={percent(peek)} />}
      <input
        aria-label="播放进度"
        aria-valuetext={`${formatTime(value)} / ${formatTime(duration)}`}
        type="range"
        min={0}
        max={duration}
        step={0.1}
        value={value}
        disabled={duration <= 0}
        onPointerDown={() => {
          dragging.current = true;
        }}
        onPointerMove={(event) => {
          if (event.pointerType !== "mouse") return;
          const { left, width } = event.currentTarget.getBoundingClientRect();
          if (width <= 0) return;
          setHoverValue(Math.max(0, Math.min(1, (event.clientX - left) / width)) * duration);
        }}
        onPointerLeave={() => setHoverValue(null)}
        onPointerUp={release}
        onPointerCancel={() => {
          dragging.current = false;
          setDragValue(null);
        }}
        onKeyDown={(event) => {
          // 原生步进只有 0.1 秒，按键跳 5 秒才有用
          const step = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5 }[event.key];
          if (!step || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
          event.preventDefault();
          event.stopPropagation();
          seekTo(Math.max(0, Math.min(duration, currentTime + step)));
        }}
        onChange={(event) => {
          const next = Number(event.currentTarget.value);
          if (dragging.current) setDragValue(next);
          else jumpTo(next);
        }}
        className={styles.input}
      />
    </div>
  );
}

export function PaperTime({ className = "" }: { className?: string }) {
  const { currentTime, duration } = usePlaybackProgress();
  return (
    <span className={`tabular-nums ${className}`}>
      {formatTime(currentTime)} / {formatTime(duration)}
    </span>
  );
}
