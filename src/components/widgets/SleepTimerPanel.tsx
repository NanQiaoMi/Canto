"use client";

import React from "react";
import { SideSheet, Word, sheetStyles } from "@/components/paper/SideSheet";
import { useSleepTimerStore, formatSleepTime } from "@/store/sleepTimerStore";

interface SleepTimerPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

const DEFAULT_MINUTES = 30;
const OPTIONS = [15, 30, 45, 60, 90];

export const SleepTimerPanel: React.FC<SleepTimerPanelProps> = ({ isOpen, onClose }) => {
  const minutes = useSleepTimerStore((state) => state.minutes);
  const remainingSeconds = useSleepTimerStore((state) => state.remainingSeconds);
  const isActive = useSleepTimerStore((state) => state.isActive);
  const setTimer = useSleepTimerStore((state) => state.setTimer);
  const startTimer = useSleepTimerStore((state) => state.startTimer);
  const pauseTimer = useSleepTimerStore((state) => state.pauseTimer);
  const resumeTimer = useSleepTimerStore((state) => state.resumeTimer);
  const cancelTimer = useSleepTimerStore((state) => state.cancelTimer);

  const picked = minutes || DEFAULT_MINUTES;
  const total = picked * 60;
  const left = remainingSeconds > 0 ? remainingSeconds : total;
  const isPaused = !isActive && remainingSeconds > 0 && remainingSeconds < total;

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

  return (
    <SideSheet isOpen={isOpen} onClose={onClose} title="睡眠定时">
      <p className={sheetStyles.sub}>时间一到，音乐自动停下。</p>
      <div className={`${sheetStyles.now} mt-5 flex-wrap justify-between`}>
        <div className={sheetStyles.text}>
          <p>{isActive ? "还剩" : isPaused ? "停在" : "放多久"}</p>
          <p role="timer" className="text-[72px] font-black leading-none tabular-nums">
            {formatSleepTime(left)}
          </p>
        </div>
        <div className="flex items-center gap-5">
          <button type="button" className={sheetStyles.solid} onClick={handleToggle}>
            {isActive ? "暂停" : isPaused ? "继续" : "开始"}
          </button>
          {(isActive || isPaused) && <Word onClick={cancelTimer}>取消</Word>}
        </div>
        <div className="h-3 w-full bg-field-on/20" aria-hidden="true">
          <div className="h-full bg-field-on" style={{ width: `${(left / total) * 100}%` }} />
        </div>
      </div>
      <div className={`${sheetStyles.body} custom-scrollbar`}>
        <h3 className={sheetStyles.group}>换个时长</h3>
        {(isActive || isPaused) && <p className="pb-2 text-soft">换了之后要重新开始。</p>}
        {OPTIONS.map((option) => (
          <div key={option} className={sheetStyles.row}>
            <b className={`${sheetStyles.text} ${sheetStyles.name}`}>{option} 分钟</b>
            {picked === option ? (
              <span className="text-spot">已选</span>
            ) : (
              <Word aria-label={`选 ${option} 分钟`} onClick={() => setTimer(option)}>
                选这个
              </Word>
            )}
          </div>
        ))}
      </div>
    </SideSheet>
  );
};
