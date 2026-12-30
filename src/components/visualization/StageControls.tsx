"use client";

import React, { useEffect, useRef } from "react";
import Image from "next/image";
import { Transport } from "@/components/paper/PlayBar";
import { PaperProgress, PaperTime } from "@/components/paper/PaperProgress";
import { formatArtist } from "@/components/paper/SideSheet";
import { describeSongFormat } from "@/lib/audio/describeSongQuality";
import {
  EFFECTS,
  effectBeside,
  effectName,
  type VisualizationEffect,
} from "@/lib/visualization/effects";
import { effectImage } from "@/lib/visualization/visualPack";
import { useStageAwake } from "@/hooks/useStageAwake";
import { usePlayerStore } from "@/store/playerStore";
import { useRecordingStore } from "@/store/recordingStore";
import { formatTime } from "@/utils/formatTime";
import styles from "./StageControls.module.css";

/** 歌名、歌手和量到的格式，像字幕一样印在画面上 */
function StageSong() {
  const song = usePlayerStore((state) => state.currentSong);
  const album = song?.album && !song.album.startsWith("未知") ? song.album : null;
  if (!song) {
    return (
      <div className={styles.song}>
        <h2 className={styles.title}>还没放歌</h2>
        <p className={styles.sub}>放一首，画面就会跟着动</p>
      </div>
    );
  }
  return (
    <div className={styles.song}>
      <h2 className={styles.title} title={song.title}>
        {song.title}
      </h2>
      <div className={styles.subs}>
        <p className={styles.sub}>
          {formatArtist(song.artist)}
          {album && `，${album}`}
        </p>
        <p className={`${styles.sub} ${styles.spec}`}>{describeSongFormat(song)}</p>
        <p className={`${styles.sub} ${styles.time}`}>
          <PaperTime />
        </p>
      </div>
    </div>
  );
}

const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };

interface EffectStripProps {
  current: VisualizationEffect;
  onPick: (effect: VisualizationEffect) => void;
}

/** 14 种画面排成一条胶片。左右键换一格，手指和滚轮横着卷 */
export function EffectStrip({ current, onPick }: EffectStripProps) {
  const ref = useRef<HTMLDivElement>(null);

  // 换到哪格，胶片就卷到哪格居中；窗口变了大小也重新居中
  useEffect(() => {
    const center = (behavior: ScrollBehavior) => {
      const strip = ref.current;
      const frame = strip?.querySelector<HTMLElement>('[aria-checked="true"]');
      if (!strip || !frame) return;
      const left = frame.offsetLeft - (strip.clientWidth - frame.offsetWidth) / 2;
      strip.scrollTo?.({ left, behavior });
    };
    const isStill = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    center(isStill ? "auto" : "smooth");
    const handleResize = () => center("auto");
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [current]);

  return (
    <div
      ref={ref}
      role="radiogroup"
      aria-label="画面"
      data-turns-sideways=""
      className={styles.film}
      onWheel={(event) => {
        if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
          event.currentTarget.scrollLeft += event.deltaY;
        }
      }}
      onKeyDown={(event) => {
        const step = STEPS[event.key];
        if (!step || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
        // 不让全局快捷键同时去跳播、调音量
        event.preventDefault();
        event.stopPropagation();
        const next = effectBeside(current, step);
        onPick(next);
        event.currentTarget.querySelector<HTMLElement>(`[data-effect="${next}"]`)?.focus();
      }}
    >
      {EFFECTS.map((effect) => (
        <button
          key={effect.id}
          type="button"
          role="radio"
          data-effect={effect.id}
          aria-checked={effect.id === current}
          tabIndex={effect.id === current ? 0 : -1}
          onClick={() => onPick(effect.id)}
          className={styles.frame}
        >
          <Image
            src={effectImage(effect.id)}
            alt=""
            width={128}
            height={80}
            unoptimized
            draggable={false}
          />
          <span>{effect.name}</span>
        </button>
      ))}
    </div>
  );
}

/** 「录下来」；正在录的时候换成时间，每秒只重画这个词 */
function RecordWord({ onClick }: { onClick: () => void }) {
  const status = useRecordingStore((state) => state.status);
  const seconds = useRecordingStore((state) => state.recordingTime);
  const isRecording = status === "recording";
  return (
    <button
      type="button"
      onClick={onClick}
      data-recording={isRecording || undefined}
      className={styles.word}
    >
      {isRecording ? `正在录 ${formatTime(seconds)}` : status === "ready" ? "看录像" : "录下来"}
    </button>
  );
}

interface StageControlsProps {
  isShown: boolean;
  current: VisualizationEffect;
  onPick: (effect: VisualizationEffect) => void;
  isFullscreen: boolean;
  onFullscreen: () => void;
  onSettings: () => void;
  onRecord: () => void;
  onClose: () => void;
}

/** 印在画面上的字和按钮，加上底下那条胶片。3 秒不动一起淡出 */
export function StageControls({
  isShown,
  current,
  onPick,
  isFullscreen,
  onFullscreen,
  onSettings,
  onRecord,
  onClose,
}: StageControlsProps) {
  const ref = useRef<HTMLDivElement>(null);
  const isAwake = useStageAwake(isShown, ref);
  return (
    <div
      ref={ref}
      data-stage-controls=""
      data-asleep={!isAwake || undefined}
      className={styles.layer}
    >
      <div className={styles.words}>
        <button type="button" onClick={onSettings} className={styles.word}>
          调画面
        </button>
        <RecordWord onClick={onRecord} />
        <button type="button" title="全屏（F）" onClick={onFullscreen} className={styles.word}>
          {isFullscreen ? "退出全屏" : "全屏"}
        </button>
        <button type="button" title="回到播放页（Esc）" onClick={onClose} className={styles.word}>
          关闭
        </button>
      </div>
      <div className={styles.foot}>
        <div className={styles.line}>
          <StageSong />
          <div className={styles.transport}>
            <Transport size={64} />
          </div>
        </div>
        <PaperProgress className={styles.progress} />
        <EffectStrip current={current} onPick={onPick} />
      </div>
      <p role="status" className="sr-only">
        画面：{effectName(current)}
      </p>
    </div>
  );
}
