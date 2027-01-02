"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Ban,
  FastForward,
  FileText,
  Hand,
  HandMetal,
  Info,
  MousePointer2,
  Pause,
  Play,
  Rewind,
  SkipBack,
  SkipForward,
  TriangleAlert,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useGestureStore } from "@/store/gestureStore";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";
import { usePlayerStore } from "@/store/playerStore";
import {
  findGestureActionDefinition,
  findGestureCommandDefinition,
  type GestureFeedbackTone,
  type GestureIconName,
} from "@/lib/gesture/types";

const TOAST_VISIBLE_MS = 1400;
const VOLUME_VISIBLE_MS = 1200;
const PLAY_BADGE_VISIBLE_MS = 1000;

const DWELL_RADIUS = 34;
const DWELL_CIRCUMFERENCE = 2 * Math.PI * DWELL_RADIUS;

const ICONS: Record<GestureIconName, LucideIcon> = {
  "swipe-left": ArrowLeft,
  "swipe-right": ArrowRight,
  "swipe-up": ArrowUp,
  "swipe-down": ArrowDown,
  hand: Hand,
  "volume-high": Volume2,
  "volume-low": Volume1,
  play: Play,
  pause: Pause,
  "skip-next": SkipForward,
  "skip-prev": SkipBack,
  mute: VolumeX,
  "fast-forward": FastForward,
  rewind: Rewind,
  lyrics: FileText,
  cursor: MousePointer2,
  fist: HandMetal,
  info: Info,
  warning: TriangleAlert,
  none: Ban,
};

const TONE_CLASSES: Record<GestureFeedbackTone, string> = {
  info: "text-ink",
  success: "text-success",
  warning: "text-warning",
  error: "text-danger",
};
/** 盖在页面最上面的一小张纸 */
const SLIP = "paper bg-sheet text-ink shadow-raise";

const VOLUME_ACTIONS: readonly string[] = ["volume_up", "volume_down"];
const PLAY_ACTIONS: readonly string[] = ["toggle_play", "toggle_mute"];

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handleChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    media.addEventListener?.("change", handleChange);
    return () => media.removeEventListener?.("change", handleChange);
  }, []);

  return reduced;
}

function useTimedVisibility(active: boolean, seq: number | null, timeoutMs: number): boolean {
  const [dismissedSeq, setDismissedSeq] = useState<number | null>(null);

  useEffect(() => {
    if (!active || seq === null) return;
    const timer = window.setTimeout(() => setDismissedSeq(seq), timeoutMs);
    return () => window.clearTimeout(timer);
  }, [active, seq, timeoutMs]);

  return active && seq !== dismissedSeq;
}

/**
 * 手势动作反馈层。
 *
 * 所有可见性都由「当前 lastEvent + 已 dismiss 的 seq」推导，事件 seq 变化即重新计时，
 * 因此同一动作连续触发也能刷新；仅计时器写在 effect 里，静态渲染（renderToStaticMarkup）
 * 也能直接断言事件内容。prefers-reduced-motion 时只保留透明度过渡。
 */
export const GestureFeedback: React.FC = () => {
  const lastEvent = useGestureStore((state) => state.lastEvent);
  const dwell = useGestureStore((state) => state.dwell);
  // S6-4: 音量读 playerStore（手势动作仍写 audioStore，经投影回填）
  const volume = usePlayerStore((state) => state.volume);
  const isPlaying = usePlaybackClock((state) => state.isPlaying);
  const currentSong = usePlayerStore((state) => state.currentSong);
  const prefersReducedMotion = usePrefersReducedMotion();

  const action = lastEvent?.action ?? null;
  const toastVisible = useTimedVisibility(
    lastEvent !== null,
    lastEvent?.seq ?? null,
    TOAST_VISIBLE_MS
  );
  const volumeVisible = useTimedVisibility(
    action !== null && VOLUME_ACTIONS.indexOf(action) >= 0,
    lastEvent?.seq ?? null,
    VOLUME_VISIBLE_MS
  );
  const playBadgeVisible = useTimedVisibility(
    action !== null && PLAY_ACTIONS.indexOf(action) >= 0,
    lastEvent?.seq ?? null,
    PLAY_BADGE_VISIBLE_MS
  );

  const volumePercent = Math.round(Math.min(1, Math.max(0, volume)) * 100);
  const dwellClamped = Math.min(1, Math.max(0, dwell?.progress ?? 0));
  const dwellPercent = Math.round(dwellClamped * 100);
  const dwellLabel = dwell ? findGestureCommandDefinition(dwell.command).label : "";

  const toastMotion = prefersReducedMotion
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : {
        initial: { opacity: 0, y: -14, scale: 0.96 },
        animate: { opacity: 1, y: 0, scale: 1 },
        exit: { opacity: 0, y: -10, scale: 0.98 },
      };
  const toastTransition = prefersReducedMotion
    ? { duration: 0.12 }
    : { type: "spring" as const, stiffness: 420, damping: 34 };

  const volumeMotion = prefersReducedMotion
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : {
        initial: { opacity: 0, x: 24 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: 18 },
      };
  const badgeMotion = prefersReducedMotion
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : {
        initial: { opacity: 0, scale: 0.9 },
        animate: { opacity: 1, scale: 1 },
        exit: { opacity: 0, scale: 1.04 },
      };

  const ToastIcon = lastEvent ? ICONS[findGestureActionDefinition(lastEvent.action).icon] : Info;

  return (
    <>
      <AnimatePresence>
        {toastVisible && lastEvent && (
          <motion.div
            key={lastEvent.seq}
            data-gesture-ignore="true"
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed left-1/2 top-6 z-[9996] -translate-x-1/2"
            initial={toastMotion.initial}
            animate={toastMotion.animate}
            exit={toastMotion.exit}
            transition={toastTransition}
          >
            <div
              className={`${SLIP} flex items-center gap-3 border-l-[6px] border-field px-5 py-3`}
            >
              <ToastIcon className={`h-5 w-5 shrink-0 ${TONE_CLASSES[lastEvent.tone]}`} />
              <div className="min-w-0">
                <div className="truncate text-subhead font-bold">{lastEvent.label}</div>
                {lastEvent.detail && (
                  <div className="truncate text-body text-soft">{lastEvent.detail}</div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {volumeVisible && (
          <motion.div
            data-gesture-ignore="true"
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed right-6 top-1/2 z-[9996] -translate-y-1/2"
            initial={volumeMotion.initial}
            animate={volumeMotion.animate}
            exit={volumeMotion.exit}
            transition={toastTransition}
          >
            <div className={`${SLIP} flex flex-col items-center gap-2 px-4 py-4`}>
              {volumePercent === 0 ? (
                <VolumeX className="h-5 w-5" />
              ) : (
                <Volume2 className="h-5 w-5" />
              )}
              <div className="relative h-24 w-3 bg-ink/15">
                <div
                  className="absolute bottom-0 left-0 right-0 bg-spot"
                  style={{ height: volumePercent + "%" }}
                />
              </div>
              <span className="text-subhead font-bold tabular-nums">{volumePercent}%</span>
              <span className="text-body text-soft">音量</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {playBadgeVisible && (
          <motion.div
            data-gesture-ignore="true"
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed left-1/2 top-1/2 z-[9996] -translate-x-1/2 -translate-y-1/2"
            initial={badgeMotion.initial}
            animate={badgeMotion.animate}
            exit={badgeMotion.exit}
            transition={toastTransition}
          >
            <div className={`${SLIP} flex flex-col items-center gap-2 px-8 py-6`}>
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-ink text-sheet">
                {isPlaying ? (
                  <Pause className="h-6 w-6 fill-current" />
                ) : (
                  <Play className="h-6 w-6 fill-current" />
                )}
              </div>
              <span className="text-title font-bold">{isPlaying ? "播放中" : "已暂停"}</span>
              <span className="max-w-[220px] truncate text-body text-soft">
                {currentSong?.title ?? "未在播放"}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {dwell && (
        <div
          data-gesture-ignore="true"
          className="pointer-events-none fixed left-1/2 top-24 z-[9994] -translate-x-1/2"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{ duration: 0.15 }}
            className={`${SLIP} flex flex-col items-center px-5 py-4`}
          >
            <div className="relative h-[88px] w-[88px] text-spot">
              <svg className="h-[88px] w-[88px] -rotate-90" viewBox="0 0 88 88" aria-hidden="true">
                <circle
                  cx={44}
                  cy={44}
                  r={DWELL_RADIUS}
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity={0.2}
                  strokeWidth={8}
                />
                <circle
                  cx={44}
                  cy={44}
                  r={DWELL_RADIUS}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={8}
                  strokeDasharray={DWELL_CIRCUMFERENCE}
                  strokeDashoffset={DWELL_CIRCUMFERENCE * (1 - dwellClamped)}
                  style={{ transition: "stroke-dashoffset 120ms linear" }}
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center text-ink">
                <span className="text-subhead font-bold tabular-nums">{dwellPercent}%</span>
              </div>
            </div>
            <span className="mt-1 text-body">{dwellLabel}</span>
          </motion.div>
        </div>
      )}
    </>
  );
};
