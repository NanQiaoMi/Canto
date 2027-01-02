"use client";

import React, { useCallback, useState } from "react";
import { BarSlider, Word } from "@/components/paper/SideSheet";
import { WidgetPopover } from "@/components/widgets/WidgetPopover";
import styles from "@/components/widgets/Widgets.module.css";
import { usePlayerStore } from "@/store/playerStore";
import { formatDuration } from "@/utils/songValidation";

export interface FloatingSpeedControlProps {
  className?: string;
}

const PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const isSame = (a: number, b: number) => Math.abs(a - b) < 0.01;

/** 播放条上的倍速：按钮写着现在几倍，点开就调，双击直接回到原速 */
export const FloatingSpeedControl: React.FC<FloatingSpeedControlProps> = ({ className = "" }) => {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = useCallback(() => setAnchor(null), []);
  // S6-4: 倍速读 playerStore（audioStore 同名字段仅为兼容投影）
  const rate = usePlayerStore((state) => state.playbackRate) || 1;
  const setRate = usePlayerStore((state) => state.setPlaybackRate);
  const reset = usePlayerStore((state) => state.resetPlaybackRate);
  const seconds = usePlayerStore((state) => state.currentSong?.duration ?? 0);
  const shown = Number(rate.toFixed(2));
  const isChanged = !isSame(rate, 1);

  return (
    <div className={`relative inline-flex items-center ${className}`}>
      <button
        type="button"
        data-testid="floating-speed-trigger"
        aria-expanded={anchor !== null}
        aria-label={`播放速度，现在 ${shown} 倍`}
        title={isChanged ? "播放速度，双击恢复原速" : "播放速度"}
        onClick={(event) => {
          const button = event.currentTarget;
          setAnchor((open) => (open ? null : button));
        }}
        onDoubleClick={() => {
          if (isChanged) reset();
        }}
        className={`flex h-8 min-w-8 items-center justify-center text-subhead font-bold tabular-nums ${
          anchor || isChanged ? "text-spot" : "text-soft hover:text-ink"
        }`}
      >
        {shown}x
      </button>

      <WidgetPopover anchor={anchor} label="播放速度" width={340} height={260} onClose={close}>
        <div className={styles.head}>
          <h3>播放速度</h3>
          {isChanged && <Word onClick={reset}>恢复原速</Word>}
        </div>
        <div className={`${styles.block} ${styles.speed}`}>
          <b>
            {shown}
            <small>倍</small>
          </b>
          {seconds > 0 && <span>这首放完要 {formatDuration(Math.round(seconds / rate))}</span>}
        </div>
        <div role="group" aria-label="常用的速度" className={styles.presets}>
          {PRESETS.map((speed) => (
            <button
              key={speed}
              type="button"
              data-testid={`speed-preset-${speed}`}
              aria-pressed={isSame(rate, speed)}
              onClick={() => setRate(speed)}
            >
              {speed}
            </button>
          ))}
        </div>
        <div className={styles.fine}>
          <BarSlider
            label="细调"
            value={shown}
            min={0.5}
            max={2}
            step={0.05}
            display={`${shown}x`}
            onChange={setRate}
          />
        </div>
      </WidgetPopover>
    </div>
  );
};

export default FloatingSpeedControl;
