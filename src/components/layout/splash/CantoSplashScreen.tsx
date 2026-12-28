"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { readSplashMode } from "./splashBoot";
import { watchFrames } from "./splashFrames";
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
 * 3) 状态机 playing → reveal → split | fade → done（done 后整体卸载，不留任何 DOM）。
 *    split：纸面沿 -42° 斜着揭开，徽标飞成左上角小 logo，字标下的粗线落成首页的进度条。
 *    playing 时主界面不绘制（见 CSS），reveal 是徽标静止、主界面在底下画好的那一小段。
 *
 * 播不播由 <head> 里的 CantoSplashBootScript 在首帧前决定；要播就每次都播完整版，
 * 只有用户主动点击或按键才提前退场。
 */

type Phase = "playing" | "reveal" | "split" | "fade" | "done";

/** 徽标飞向首页小 logo 的位移与缩放 */
interface Flight {
  x: number;
  y: number;
  scale: number;
}

interface PlaybackContext {
  t0: number;
  reduced: boolean;
  exited: boolean;
  /** 最早可以退场的时刻，以及用哪种方式退场 */
  leaveAt: number;
  leaveBy: "split" | "fade";
}

/** 字标下的粗线落到首页进度条的位置（起点矩形 + 位移与缩放） */
interface RuleFlight {
  left: number;
  top: number;
  width: number;
  height: number;
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
}

const HOME_LOGO_SELECTOR = "[data-canto-home-logo] svg";
const HOME_RULE_SELECTOR = "[data-canto-home-rule]";

/** 首页上对应的元素不在画面里（别的视图、窗口太窄）时返回 null，改为原地淡出 */
function measurePair(splashRoot: HTMLElement | null, part: string, homeSelector: string) {
  const target = document.querySelector(homeSelector);
  const source = splashRoot?.querySelector(`[data-part="${part}"]`);
  if (!target || !source) return null;
  if (target.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) === false) {
    return null;
  }
  const to = target.getBoundingClientRect();
  const from = source.getBoundingClientRect();
  const onScreen =
    to.width > 0 &&
    to.left >= 0 &&
    to.top >= 0 &&
    to.right <= window.innerWidth &&
    to.bottom <= window.innerHeight;
  return onScreen && from.width > 0 ? { from, to } : null;
}

function measureFlight(splashRoot: HTMLElement | null): Flight | null {
  const pair = measurePair(splashRoot, "emblem", HOME_LOGO_SELECTOR);
  if (!pair) return null;
  const { from, to } = pair;
  return { x: to.left - from.left, y: to.top - from.top, scale: to.width / from.width };
}

function measureRule(splashRoot: HTMLElement | null): RuleFlight | null {
  const pair = measurePair(splashRoot, "underline", HOME_RULE_SELECTOR);
  if (!pair || pair.from.height === 0) return null;
  const { from, to } = pair;
  return {
    left: from.left,
    top: from.top,
    width: from.width,
    height: from.height,
    x: to.left - from.left,
    y: to.top - from.top,
    scaleX: to.width / from.width,
    scaleY: to.height / from.height,
  };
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

/** 徽标与首页小 logo 重合的瞬间，小 logo 轻轻一弹作为收尾 */
function bounceHomeLogo() {
  document
    .querySelector(HOME_LOGO_SELECTOR)
    ?.animate?.(
      [{ transform: "scale(1)" }, { transform: "scale(1.2)" }, { transform: "scale(1)" }],
      { duration: SPLASH_TIMING.landBounceMs, easing: "ease-out" }
    );
}

function rewindAnimations(el: HTMLElement | null) {
  el?.getAnimations?.({ subtree: true }).forEach((animation) => {
    animation.currentTime = 0;
  });
}

export function CantoSplashScreen() {
  const [phase, setPhase] = useState<Phase>("playing");
  const [flight, setFlight] = useState<Flight | null>(null);
  const [rule, setRule] = useState<RuleFlight | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const ctxRef = useRef<PlaybackContext | null>(null);
  const idPrefix = `canto-splash-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  /** 开始退场：先放出主界面让它绘制，画好后（见 reveal 阶段）才真正离开 */
  const exit = useCallback((leaveAt?: number) => {
    const ctx = ctxRef.current;
    if (!ctx || ctx.exited) return;
    const now = performance.now();
    ctx.exited = true;
    ctx.leaveAt = leaveAt ?? now;
    ctx.leaveBy = ctx.reduced || now - ctx.t0 < SPLASH_TIMING.splitReadyMs ? "fade" : "split";
    setPhase("reveal");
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
      rewindAnimations(el);
      const t0 = performance.now();
      ctxRef.current = { t0, reduced, exited: false, leaveAt: 0, leaveBy: "split" };
      const playMs = reduced ? SPLASH_TIMING.reducedHoldMs : SPLASH_TIMING.revealMs;
      const leaveAt = t0 + (reduced ? SPLASH_TIMING.reducedHoldMs : SPLASH_TIMING.fullMs);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => exit(leaveAt), playMs);
    };

    // 画面流畅了再开跑；起步阶段若仍卡住，开头会被吃掉，就倒回第 0 帧。
    ctxRef.current = null;
    let stopWatching = watchFrames({
      stallMs: SPLASH_TIMING.stallMs,
      calmMs: SPLASH_TIMING.warmupCalmMs,
      limitMs: SPLASH_TIMING.settleLimitMs,
      onSettled: () => {
        startFromZero();
        stopWatching = watchFrames({
          stallMs: SPLASH_TIMING.stallMs,
          calmMs: SPLASH_TIMING.settledMs,
          limitMs: SPLASH_TIMING.settleLimitMs,
          onStall: () => {
            if (!ctxRef.current?.exited) startFromZero();
          },
        });
      },
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (isSkipKey(event)) exit();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      stopWatching();
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [exit]);

  useEffect(() => {
    const ctx = ctxRef.current;
    if (phase !== "reveal" || !ctx) return;
    let timer: number | undefined;
    const leave = () => {
      setFlight(ctx.leaveBy === "split" ? measureFlight(rootRef.current) : null);
      setRule(ctx.leaveBy === "split" ? measureRule(rootRef.current) : null);
      setPhase(ctx.leaveBy);
    };
    const stopWatching = watchFrames({
      stallMs: SPLASH_TIMING.stallMs,
      calmMs: SPLASH_TIMING.settledMs,
      limitMs: SPLASH_TIMING.revealLimitMs,
      onSettled: () => {
        timer = window.setTimeout(leave, Math.max(0, ctx.leaveAt - performance.now()));
      },
    });
    return () => {
      stopWatching();
      window.clearTimeout(timer);
    };
  }, [phase]);

  useEffect(() => {
    if (phase !== "split" && phase !== "fade") return;
    const ms = phase === "split" ? SPLASH_TIMING.splitExitMs : SPLASH_TIMING.fadeExitMs;
    const finish = () => {
      if (flight) bounceHomeLogo();
      setPhase("done");
    };
    let timer = window.setTimeout(finish, ms);
    // 退场起步卡住时同样从头来，免得纸面和徽标跳一截
    const stopWatching = watchFrames({
      stallMs: SPLASH_TIMING.exitStallMs,
      calmMs: SPLASH_TIMING.settledMs,
      limitMs: SPLASH_TIMING.exitSettleLimitMs,
      onStall: () => {
        rewindAnimations(rootRef.current);
        window.clearTimeout(timer);
        timer = window.setTimeout(finish, ms);
      },
    });
    return () => {
      stopWatching();
      window.clearTimeout(timer);
    };
  }, [phase, flight]);

  if (phase === "done") return null;

  const flightVars = flight
    ? ({
        "--fly-x": `${flight.x}px`,
        "--fly-y": `${flight.y}px`,
        "--fly-s": flight.scale,
      } as React.CSSProperties)
    : undefined;

  return (
    <div
      ref={rootRef}
      data-testid="canto-splash-screen"
      data-phase={phase}
      data-flight={flight ? "home-logo" : undefined}
      role="presentation"
      className={cx(
        styles.root,
        phase === "fade" && styles.fading,
        phase === "split" && styles.splitting,
        phase === "split" && flight !== null && styles.flying
      )}
      style={{ ...SPLASH_ROOT_VARS, ...flightVars }}
      onClick={() => exit()}
    >
      {(phase === "reveal" || phase === "split") && (
        <div data-testid="canto-splash-sheet" className={styles.sheet} aria-hidden="true" />
      )}
      <SplashArtwork key="artwork" live={phase !== "split"} idPrefix={idPrefix} />
      {rule && (
        <div
          data-testid="canto-splash-rule"
          className={styles.rule}
          aria-hidden="true"
          style={
            {
              left: rule.left,
              top: rule.top,
              width: rule.width,
              height: rule.height,
              "--rule-x": `${rule.x}px`,
              "--rule-y": `${rule.y}px`,
              "--rule-sx": rule.scaleX,
              "--rule-sy": rule.scaleY,
            } as React.CSSProperties
          }
        />
      )}
    </div>
  );
}
