"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { readSplashMode } from "./splashBoot";
import { SPLASH_TIMING } from "./splashTimeline";
import { SPLASH_ROOT_VARS, SplashArtwork, cx } from "./SplashArtwork";
import styles from "./CantoSplash.module.css";

/**
 * Canto 开屏（构成主义版）。
 *
 * 画面全部由 CSS 关键帧驱动（见 CantoSplash.module.css），这里只负责：
 * 1) 把时间轴 / 构图常量写成 CSS 变量；
 * 2) 挂载后等浏览器真正画出首帧，再锚定播放起点并解除暂停（data-armed="true"），确保
 *    CSS 动画与 JS 退场计时器同步，不被漫长水合吃掉播放时长；
 * 3) 状态机 playing → split | fade → done（done 后整体卸载，不留任何 DOM）。
 *
 * 播不播由 <head> 里的 CantoSplashBootScript 在首帧前决定；要播就每次都播完整版，
 * 只有用户主动点击或按键才提前退场。
 */

type Phase = "playing" | "split" | "fade" | "done";

interface PlaybackContext {
  t0: number;
  reduced: boolean;
  exited: boolean;
}

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
    : false;
}

const MODIFIER_KEYS = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock"]);

/** 刷新时按住的键会在新页面继续连发，组合键是别的操作，都不算「跳过」 */
function isSkipKey(event: KeyboardEvent): boolean {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return false;
  return !MODIFIER_KEYS.has(event.key);
}

export function CantoSplashScreen() {
  const [phase, setPhase] = useState<Phase>("playing");
  const rootRef = useRef<HTMLDivElement | null>(null);
  const ctxRef = useRef<PlaybackContext | null>(null);
  const idPrefix = `canto-splash-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const exit = useCallback(() => {
    const ctx = ctxRef.current;
    if (!ctx || ctx.exited) return;
    ctx.exited = true;
    const progress = performance.now() - ctx.t0;
    setPhase(ctx.reduced || progress < SPLASH_TIMING.splitReadyMs ? "fade" : "split");
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const mode = readSplashMode(root, window.location);
    if (mode === "off") {
      const t = window.setTimeout(() => setPhase("done"), 0);
      return () => window.clearTimeout(t);
    }

    const reduced = prefersReducedMotion();
    let timer: number | undefined;
    const startFromZero = () => {
      const el = rootRef.current;
      el?.setAttribute("data-armed", "true");
      el?.getAnimations?.({ subtree: true }).forEach((animation) => {
        animation.currentTime = 0;
      });
      ctxRef.current = { t0: performance.now(), reduced, exited: false };
      window.clearTimeout(timer);
      timer = window.setTimeout(exit, reduced ? SPLASH_TIMING.reducedHoldMs : SPLASH_TIMING.fullMs);
    };

    // 挂载后隔一帧再开跑；冷启动时浏览器在起步阶段可能好几百毫秒画不出画面，开头会被
    // 吃掉，所以卡住就倒回第 0 帧，直到连续流畅 settledMs 或等满 settleLimitMs 为止。
    // 后台标签页不派发 rAF，会等用户切过来才播。
    let frame = 0;
    let firstAt = 0;
    let lastAt = 0;
    const requestTick = () => {
      frame = window.requestAnimationFrame(tick);
    };
    const tick = () => {
      const now = performance.now();
      const ctx = ctxRef.current;
      if (ctx?.exited) return;
      if (!lastAt) {
        firstAt = now;
      } else if (!ctx || now - lastAt > SPLASH_TIMING.stallMs) {
        startFromZero();
      } else if (now - ctx.t0 >= SPLASH_TIMING.settledMs) {
        return;
      }
      lastAt = now;
      if (!ctxRef.current || now - firstAt < SPLASH_TIMING.settleLimitMs) requestTick();
    };
    ctxRef.current = null;
    requestTick();
    const onKeyDown = (event: KeyboardEvent) => {
      if (isSkipKey(event)) exit();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [exit]);

  useEffect(() => {
    if (phase !== "split" && phase !== "fade") return;
    const ms = phase === "split" ? SPLASH_TIMING.splitExitMs : SPLASH_TIMING.fadeExitMs;
    const t = window.setTimeout(() => setPhase("done"), ms);
    return () => window.clearTimeout(t);
  }, [phase]);

  if (phase === "done") return null;

  return (
    <div
      ref={rootRef}
      data-testid="canto-splash-screen"
      data-phase={phase}
      role="presentation"
      className={cx(
        styles.root,
        phase === "fade" && styles.fading,
        phase === "split" && styles.splitting
      )}
      style={SPLASH_ROOT_VARS}
      onClick={exit}
    >
      {phase === "split" ? (
        <>
          <div
            data-testid="canto-splash-half"
            data-half="top"
            className={cx(styles.half, styles.halfTop)}
          >
            <div className={cx(styles.halfClip, styles.halfClipTop)}>
              <SplashArtwork live={false} idPrefix={`${idPrefix}-top`} />
            </div>
            <span
              data-testid="canto-splash-seam"
              data-seam="top"
              className={cx(styles.seam, styles.seamTop)}
              aria-hidden="true"
            />
          </div>
          <div
            data-testid="canto-splash-half"
            data-half="bottom"
            className={cx(styles.half, styles.halfBottom)}
          >
            <div className={cx(styles.halfClip, styles.halfClipBottom)}>
              <SplashArtwork live={false} idPrefix={`${idPrefix}-bottom`} />
            </div>
            <span
              data-testid="canto-splash-seam"
              data-seam="bottom"
              className={cx(styles.seam, styles.seamBottom)}
              aria-hidden="true"
            />
          </div>
        </>
      ) : (
        <SplashArtwork live idPrefix={idPrefix} />
      )}
    </div>
  );
}
