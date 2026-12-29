"use client";

import React from "react";
import { useBilingualLyricParser } from "@/hooks/useBilingualLyricParser";
import { usePlayerStore } from "@/store/playerStore";
import { formatTime } from "@/utils/formatTime";
import styles from "./PaperProgress.module.css";

/** 进度条上指着的那一刻：时间和那时候唱的一句。没有歌词就只有时间。 */
export function ProgressPeek({ time, percent }: { time: number; percent: number }) {
  const lrc = usePlayerStore((state) => state.currentSong?.lyrics);
  const { lyrics, getCurrentLyricIndex } = useBilingualLyricParser(lrc);
  const line = lyrics.merged[getCurrentLyricIndex(time)]?.original;
  return (
    <div aria-hidden="true" data-testid="progress-peek">
      <span className={styles.at} style={{ left: `${percent}%` }} />
      {/* 按同样的比例往回挪自己的宽度，到两头也不会出界 */}
      <span
        className={styles.peek}
        style={{ left: `${percent}%`, transform: `translateX(-${percent}%)` }}
      >
        <b>{formatTime(time)}</b>
        {line && <span>{line}</span>}
      </span>
    </div>
  );
}
