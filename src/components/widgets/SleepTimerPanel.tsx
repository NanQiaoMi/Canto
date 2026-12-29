"use client";

import React, { useRef, useState } from "react";
import { SideSheet, Word, sheetStyles } from "@/components/paper/SideSheet";
import {
  LABEL_RADIUS,
  MAX_MINUTES,
  minutesAt,
  readMinutes,
  ringRadius,
  ringShares,
} from "@/lib/disc/sleepRings";
import { useSleepTimerStore, formatSleepTime } from "@/store/sleepTimerStore";
import styles from "./SleepTimerPanel.module.css";

interface SleepTimerPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

const DEFAULT_MINUTES = 30;
const OPTIONS = [15, 30, 45, 60, 90];
const clockOf = (time: number) =>
  new Date(time).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });

/** 一张能拨的唱片：点或拖到哪一圈就放多久，方向键一次一分钟 */
function SleepDisc({
  seconds,
  minutes,
  note,
  onPreview,
  onPick,
}: {
  seconds: number;
  minutes: number;
  note: string;
  onPreview: (minutes: number | null) => void;
  onPick: (minutes: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const isDown = useRef(false);

  const minutesOf = (event: React.PointerEvent) => {
    const box = ref.current!.getBoundingClientRect();
    const x = event.clientX - (box.left + box.width / 2);
    const y = event.clientY - (box.top + box.height / 2);
    return minutesAt(Math.hypot(x, y) / (box.width / 2));
  };
  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const steps: Record<string, number> = {
      ArrowUp: 1,
      ArrowRight: 1,
      ArrowDown: -1,
      ArrowLeft: -1,
      PageUp: 5,
      PageDown: -5,
      Home: -MAX_MINUTES,
      End: MAX_MINUTES,
    };
    const step = steps[event.key];
    if (!step) return;
    // 不能漏给音量和快进
    event.preventDefault();
    event.stopPropagation();
    onPick(Math.max(1, Math.min(MAX_MINUTES, minutes + step)));
  };

  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-label="放多久"
      aria-valuemin={1}
      aria-valuemax={MAX_MINUTES}
      aria-valuenow={Math.min(minutes, MAX_MINUTES)}
      aria-valuetext={`${minutes} 分钟`}
      className={styles.disc}
      onKeyDown={handleKeyDown}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        isDown.current = true;
        event.currentTarget.setPointerCapture?.(event.pointerId);
        onPreview(minutesOf(event));
      }}
      onPointerMove={(event) => isDown.current && onPreview(minutesOf(event))}
      onPointerUp={(event) => {
        if (!isDown.current) return;
        isDown.current = false;
        onPick(minutesOf(event));
      }}
      onPointerCancel={() => {
        isDown.current = false;
        onPreview(null);
      }}
    >
      <svg viewBox="0 0 100 100" aria-hidden="true">
        {ringShares(seconds).map((share, index) => (
          <React.Fragment key={index}>
            <circle cx="50" cy="50" r={ringRadius(index)} className={styles.groove} />
            {share > 0 && (
              <circle
                cx="50"
                cy="50"
                r={ringRadius(index)}
                pathLength={1}
                strokeDasharray={share < 1 ? `${share} 1` : undefined}
                className={styles.ring}
              />
            )}
          </React.Fragment>
        ))}
        <circle cx="50" cy="50" r={LABEL_RADIUS - 1} className={styles.label} />
      </svg>
      <span className={styles.time}>
        <span>{note}</span>
        <b role="timer" data-long={seconds >= 3600 || undefined}>
          {formatSleepTime(seconds)}
        </b>
      </span>
    </div>
  );
}

export const SleepTimerPanel: React.FC<SleepTimerPanelProps> = ({ isOpen, onClose }) => {
  const minutes = useSleepTimerStore((state) => state.minutes);
  const remainingSeconds = useSleepTimerStore((state) => state.remainingSeconds);
  const isActive = useSleepTimerStore((state) => state.isActive);
  const endTime = useSleepTimerStore((state) => state.endTime);
  const setTimer = useSleepTimerStore((state) => state.setTimer);
  const startTimer = useSleepTimerStore((state) => state.startTimer);
  const pauseTimer = useSleepTimerStore((state) => state.pauseTimer);
  const resumeTimer = useSleepTimerStore((state) => state.resumeTimer);
  const cancelTimer = useSleepTimerStore((state) => state.cancelTimer);
  /** 正在拨、还没松手的时长 */
  const [draft, setDraft] = useState<number | null>(null);
  const [typed, setTyped] = useState("");

  const picked = minutes || DEFAULT_MINUTES;
  const total = picked * 60;
  const left = draft ? draft * 60 : remainingSeconds > 0 ? remainingSeconds : total;
  const isPaused = !isActive && remainingSeconds > 0 && remainingSeconds < total;
  const isRunning = isActive || isPaused;
  const own = readMinutes(typed);

  const handleToggle = () => {
    if (isActive) {
      pauseTimer();
    } else if (isPaused) {
      resumeTimer();
    } else {
      // 没挑过时长就按显示的 30 分钟开始
      if (!minutes) setTimer(DEFAULT_MINUTES);
      startTimer();
    }
  };
  // 正在倒数时改时长，从新的时长接着倒数，不用再点一次开始
  const pick = (next: number) => {
    setDraft(null);
    setTimer(next);
    if (isActive) startTimer();
  };
  /** 方向键从剩下的时间上加减，不是从最初定的时长 */
  const current = Math.max(1, Math.ceil(left / 60));

  return (
    <SideSheet isOpen={isOpen} onClose={onClose} title="睡眠定时">
      <p className={sheetStyles.sub}>时间一到，音乐自动停下。</p>
      <div className={`${sheetStyles.body} custom-scrollbar pb-8`}>
        <div className={`${sheetStyles.now} ${styles.stage}`}>
          <SleepDisc
            seconds={left}
            minutes={current}
            note={draft ? "放到" : isActive ? "还剩" : isPaused ? "停在" : "放多久"}
            onPreview={setDraft}
            onPick={pick}
          />
          <div className={styles.go}>
            <button type="button" className={sheetStyles.solid} onClick={handleToggle}>
              {isActive ? "暂停" : isPaused ? "继续" : "开始"}
            </button>
            {isRunning && <Word onClick={cancelTimer}>取消</Word>}
            {isActive && endTime && <span>{clockOf(endTime)} 停下</span>}
          </div>
        </div>

        <p className="mt-4 text-soft">
          在唱片上点一圈或拖动，一圈 5 分钟，越往外越久。时间过去，外面的圈会一圈圈变少。
        </p>
        <div role="group" aria-label="常用时长" className={styles.options}>
          {OPTIONS.map((option) => (
            <Word
              key={option}
              aria-label={`选 ${option} 分钟`}
              aria-pressed={!isRunning && picked === option}
              onClick={() => pick(option)}
            >
              {option} 分钟
            </Word>
          ))}
        </div>
        <form
          className={styles.own}
          onSubmit={(event) => {
            event.preventDefault();
            if (!own) return;
            pick(own);
            setTyped("");
          }}
        >
          <label>
            自己填
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={24 * 60}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              aria-label="自己填几分钟"
              className={sheetStyles.field}
            />
            分钟
          </label>
          <Word type="submit" disabled={!own}>
            就这么久
          </Word>
        </form>
      </div>
    </SideSheet>
  );
};
