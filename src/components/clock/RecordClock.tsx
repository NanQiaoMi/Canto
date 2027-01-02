"use client";

import React, { useEffect, useRef, useState } from "react";
import { EngravedDisc } from "@/components/paper/EngravedDisc";
import { formatArtist } from "@/components/paper/SideSheet";
import { useIdleHide } from "@/hooks/useIdleHide";
import { useShownSong } from "@/hooks/useShownSong";
import { useWakeLock } from "@/hooks/useWakeLock";
import {
  blankGroove,
  clockAngles,
  driftAt,
  spokenTime,
  turnForward,
  twoDigits,
  untilNextSecond,
} from "@/lib/disc/clock";
import styles from "./RecordClock.module.css";

const NOTE_MS = 7000;
/** 隔了这么久才更新，说明刚从后台回来或改过系统时间：直接摆正，不转过去 */
const JUMP_MS = 1500;
const HOURS = Array.from({ length: 12 }, (_, i) => i * 30);
const BLANK = blankGroove(34);
const turned = (degrees: number) => ({ transform: `rotate(${degrees}deg)` });

interface Moment {
  date: Date;
  /** 秒针一直往前累加的角度 */
  second: number;
  isJump: boolean;
}

const momentAt = (date: Date, last?: Moment): Moment => {
  const { second } = clockAngles(date);
  const passed = last ? date.getTime() - last.date.getTime() : Infinity;
  const isJump = passed < 0 || passed > JUMP_MS;
  return { date, second: last && !isJump ? turnForward(last.second, second) : second, isJump };
};

/** 每秒醒一次，时间总是现读，不靠累加；页面藏起来就停 */
function useMoment(): Moment {
  const [moment, setMoment] = useState(() => momentAt(new Date()));
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      clearTimeout(timer);
      if (document.hidden) return;
      const date = new Date();
      setMoment((last) => momentAt(date, last));
      timer = setTimeout(tick, untilNextSecond(date.getTime()));
    };
    tick();
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return moment;
}

/** 会走的部分单独一层，唱片不用跟着每秒算一遍 */
function Hands({ moment: { date, second, isJump } }: { moment: Moment }) {
  const { hour, minute } = clockAngles(date);
  return (
    <>
      <span
        data-hand="second"
        data-jump={isJump || undefined}
        className={`${styles.arm} ${styles.second}`}
        style={turned(second)}
      />
      <span data-hand="hour" className={`${styles.arm} ${styles.hour}`} style={turned(hour)} />
      <span
        data-hand="minute"
        className={`${styles.arm} ${styles.minute}`}
        style={turned(minute)}
      />
      <span className={styles.pin} />
    </>
  );
}

const Record = React.memo(function Record() {
  const song = useShownSong();
  return (
    <>
      <div className={styles.record}>
        {song ? (
          <EngravedDisc song={song} stage full className={styles.disc} />
        ) : (
          <svg viewBox="0 0 100 100" className={styles.blank} data-testid="blank-record">
            <path d={BLANK} />
          </svg>
        )}
      </div>
      {HOURS.map((degrees) => (
        <span
          key={degrees}
          data-quarter={degrees % 90 === 0 || undefined}
          className={`${styles.arm} ${styles.mark}`}
          style={turned(degrees)}
        />
      ))}
    </>
  );
});

function Screen({ note }: { note: string | null }) {
  const moment = useMoment();
  const song = useShownSong();
  const { date } = moment;
  const [x, y] = driftAt(date.getTime());
  return (
    <div
      data-testid="clock-drift"
      className={styles.layout}
      style={{ transform: `translate(${x}px, ${y}px)` }}
    >
      <div className={styles.words}>
        <p id="record-clock-time" className="sr-only">
          {spokenTime(date)}
        </p>
        <div className={styles.digits} aria-hidden="true">
          <span>{twoDigits(date.getHours())}</span>
          <span>{twoDigits(date.getMinutes())}</span>
        </div>
        <div className={styles.caption}>
          <div className={styles.song} data-covered={note !== null || undefined}>
            <b>{song?.title ?? "现在没有放歌"}</b>
            {song && <span>{formatArtist(song.artist)}</span>}
          </div>
          <p role="status" className={styles.note}>
            {note}
          </p>
        </div>
      </div>
      <div className={styles.face} aria-hidden="true">
        <Record />
        <Hands moment={moment} />
      </div>
    </div>
  );
}

function Clock({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const isIdle = useIdleHide(false);
  const wakeLock = useWakeLock(true);
  const willSleep = wakeLock === "unsupported" || wakeLock === "refused";
  const [isNoteOver, setIsNoteOver] = useState(false);

  useEffect(() => {
    if (!willSleep) return;
    const timer = setTimeout(() => setIsNoteOver(true), NOTE_MS);
    return () => clearTimeout(timer);
  }, [willSleep]);

  // 捕获阶段截断，免得同一次 Esc 又关掉下面的一层
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [onClose]);

  useEffect(() => {
    const screen = ref.current;
    const opener = document.activeElement;
    screen?.focus({ preventScroll: true });
    return () => {
      const active = document.activeElement;
      const isLost = !active || active === document.body || screen?.contains(active);
      if (isLost && opener instanceof HTMLElement && opener.isConnected) {
        opener.focus({ preventScroll: true });
      }
    };
  }, []);

  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label="唱片钟"
      aria-describedby="record-clock-time"
      tabIndex={-1}
      data-idle={isIdle || undefined}
      className={styles.screen}
      // 双击打开时，第二下会落在这里，不能当成退出
      onClick={(event) => event.detail < 2 && onClose()}
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        event.preventDefault();
        closeRef.current?.focus();
      }}
    >
      <Screen
        note={
          willSleep && !isNoteOver
            ? "这个浏览器不能让屏幕一直亮着，要去系统设置里关掉自动熄屏"
            : null
        }
      />
      {/* 点它会冒泡到整屏的点击，不另写一遍 */}
      <button
        ref={closeRef}
        type="button"
        title="关闭（Esc）"
        data-keep-visible
        className={`word-line ${styles.close}`}
      >
        关闭
      </button>
    </div>
  );
}

/** 唱片钟：正在放的唱片当钟面，铺满整屏放在桌边 */
export function RecordClock({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  return isOpen ? <Clock onClose={onClose} /> : null;
}

export default RecordClock;
