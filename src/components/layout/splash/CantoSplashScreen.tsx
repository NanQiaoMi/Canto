"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { readSplashMode } from "./splashBoot";
import { watchFrames } from "./splashFrames";
import {
  boxOf,
  enterHome,
  isHomePending,
  measureLanding,
  readInk,
  type HomeEntrance,
} from "./splashHome";
import { createSplashPainter, type SplashLanding, type SplashStage } from "./splashPainter";
import { SPLASH_TIMING, stepFor } from "./splashTimeline";
import styles from "./CantoSplash.module.css";

/**
 * Canto 开屏「落针」。
 *
 * 光扫过唱片的刻线，色带切出月牙，长成徽标，然后原地变成首页：徽标和 CANTO 飞到左上角。
 * 画面画在一张画布上（splashPainter.ts），首页的入场跟同一个时钟走（splashHome.ts）。
 * 这里只管时钟和阶段：
 *
 *   playing → reveal → home | fade → done
 *
 * playing 时主界面不绘制（见 CSS）；reveal 是构图静止、主界面在底下画好的那一小段；
 * 首页不在画面里、跳过得太早或减少动态效果时走 fade。done 后整体卸载，首页不留痕迹。
 *
 * 播不播由 <head> 里的 CantoSplashBootScript 在首帧前决定；要播就每次都播完整版。
 */

type Phase = "playing" | "reveal" | "home" | "fade" | "done";

const MAX_PIXEL_RATIO = 2;
const MODIFIER_KEYS = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock"]);

const prefersReducedMotion = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** 刷新时按住的键会在新页面继续连发，组合键是别的操作，都不算「跳过」 */
function isSkipKey(event: KeyboardEvent): boolean {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return false;
  return !MODIFIER_KEYS.has(event.key);
}

export function CantoSplashScreen() {
  const [phase, setPhase] = useState<Phase>("playing");
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const discRef = useRef<HTMLDivElement>(null);
  const ruleRef = useRef<HTMLDivElement>(null);
  const skipRef = useRef<() => void>(() => undefined);
  const skip = useCallback(() => skipRef.current(), []);

  useEffect(() => {
    if (readSplashMode(document.documentElement, window.location) === "off") {
      const timer = window.setTimeout(() => setPhase("done"), 0);
      return () => window.clearTimeout(timer);
    }

    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d");
    const pixelRatio = Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1);
    const painter =
      ctx && typeof Path2D !== "undefined" ? createSplashPainter(ctx, pixelRatio) : null;
    const ink = readInk();
    const isReduced = prefersReducedMotion();
    const lastMs = isReduced ? SPLASH_TIMING.reducedHoldMs : SPLASH_TIMING.stillMs;
    const leaveMs = isReduced ? SPLASH_TIMING.reducedHoldMs : SPLASH_TIMING.handoffMs;

    let current: Phase = "playing";
    let stage: SplashStage;
    let landing: SplashLanding | null = null;
    let entrance: HomeEntrance | null = null;
    let t = 0;
    let rate = 1;
    let willFade = isReduced;
    let isSkipped = false;
    let lastGap = 0;
    let lastAt = 0;
    let waited = 0;
    let calm = 0;
    let faded = 0;
    let frame = 0;

    const go = (next: Phase) => {
      current = next;
      setPhase(next);
    };
    const paint = () => painter?.paint(isReduced ? SPLASH_TIMING.stillMs : t, stage, ink, landing);
    const measureStage = () => {
      const { innerWidth: width, innerHeight: height } = window;
      const disc = boxOf(discRef.current!);
      const radius = disc.width / 2;
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      stage = {
        width,
        height,
        disc: { x: disc.x + radius, y: disc.y + radius, radius },
        rule: boxOf(ruleRef.current!),
      };
    };
    const leave = () => {
      landing = willFade || !ctx || !painter ? null : measureLanding(ctx);
      if (!landing) return go("fade");
      entrance = enterHome();
      entrance.seek(t);
      go("home");
    };
    const finish = () => {
      entrance?.finish();
      entrance = null;
      go("done");
    };

    const advance = (now: number) => {
      const gap = Math.max(0, now - lastAt);
      const step = stepFor(gap, lastGap);
      lastAt = now;
      lastGap = gap;

      if (current === "playing" || current === "reveal") {
        // 主界面没画好就停在静止的构图上等；早早跳过的，画面定在跳过的那一刻
        if (!(willFade && isSkipped)) t = Math.min(leaveMs, t + step * rate);
        if (current === "playing" && (isSkipped || t >= lastMs)) {
          go("reveal");
        } else if (current === "reveal") {
          waited += gap;
          calm = gap > SPLASH_TIMING.stallMs ? 0 : calm + gap;
          const isReady = calm >= SPLASH_TIMING.revealCalmMs && !isHomePending();
          const isDue = t >= leaveMs || (willFade && isSkipped);
          if (isDue && (isReady || waited >= SPLASH_TIMING.revealLimitMs)) leave();
        }
        paint();
      } else if (current === "home") {
        t += step * rate;
        if (t >= SPLASH_TIMING.endMs) return finish();
        entrance?.seek(t);
        paint();
      } else {
        faded += step;
        if (faded >= SPLASH_TIMING.fadeMs) return finish();
        rootRef.current!.style.opacity = String(1 - faded / SPLASH_TIMING.fadeMs);
      }
    };
    // 开屏盖着整个播放器：画到一半出错就直接让开，不能挡在上面
    const tick = (now: number) => {
      try {
        advance(now);
      } catch (error) {
        console.error("[splash] 开屏出错，直接进入首页", error);
        finish();
      }
      if (current !== "done") frame = window.requestAnimationFrame(tick);
    };

    measureStage();
    // 字标要用到，先取；没取到之前会用备用字体
    void document.fonts?.load?.("400 20px Outfit", "CANTO").catch(() => undefined);

    const stopWarmup = watchFrames({
      stallMs: SPLASH_TIMING.stallMs,
      calmMs: SPLASH_TIMING.warmupCalmMs,
      limitMs: SPLASH_TIMING.warmupLimitMs,
      onSettled: () => {
        rootRef.current?.setAttribute("data-armed", "true");
        lastAt = performance.now();
        frame = window.requestAnimationFrame(tick);
      },
    });

    skipRef.current = () => {
      if (isSkipped || current === "fade") return;
      isSkipped = true;
      rate = SPLASH_TIMING.skipRate;
      if (t < SPLASH_TIMING.formedMs) willFade = true;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (isSkipKey(event)) skipRef.current();
    };
    const onResize = () => {
      // 已经在往首页落，落点变了就直接到首页
      if (current === "home") {
        window.cancelAnimationFrame(frame);
        finish();
      } else if (current !== "done") {
        measureStage();
        paint();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);
    return () => {
      stopWarmup();
      window.cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
      entrance?.finish();
    };
  }, []);

  if (phase === "done") return null;

  return (
    <div
      ref={rootRef}
      data-testid="canto-splash-screen"
      data-phase={phase}
      role="presentation"
      className={styles.root}
      onClick={skip}
    >
      <div ref={discRef} className={styles.disc} />
      <div ref={ruleRef} data-testid="canto-splash-rule" className={styles.rule} />
      <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />
    </div>
  );
}
