/**
 * Canto 开屏时间轴（毫秒）。改节奏只改这里。
 *
 * 光：一束光扫过唱片的刻线，镜头从特写慢慢拉远
 * 切：一根细斜线展开成色带，唱片被切成月牙
 * 成：光矛、轨道、字标依次长出来，然后静止
 * 化：首页在底下画好后，徽标和 CANTO 飞去左上角，其余原地变成首页
 */

export interface SplashCue {
  at: number;
  end: number;
}

const cue = (at: number, end: number): SplashCue => ({ at, end });

/** 所有动作都结束、画面静止的时刻：主界面从这时开始在底下绘制 */
const STILL_MS = 2360;
/** 开始变成首页的时刻（主界面没画好会停在这一帧等） */
const HANDOFF_MS = 2520;
const h = (from: number, to: number) => cue(HANDOFF_MS + from, HANDOFF_MS + to);

export const SPLASH_CUES = {
  grooves: cue(0, 700),
  light: cue(0, 1750),
  camera: cue(60, 1420),
  bandLine: cue(640, 1240),
  bandOpen: cue(960, 1720),
  /** 刻线变粗，直到连成实心的月牙 */
  solid: cue(1000, 1600),
  cut: cue(880, 1610),
  orbits: cue(1330, 2180),
  rule: cue(1420, 2060),
  spears: cue(1430, 2130),
  letters: cue(1520, 2140),
  stars: cue(1960, STILL_MS),
} as const;

export const HANDOFF_CUES = {
  emblem: h(0, 760),
  wordmark: h(50, 810),
  grain: h(0, 700),
  band: h(40, 640),
  ruleGrow: h(100, 600),
  ruleRetract: h(300, 900),
  disc: h(210, 920),
  title: h(400, 930),
  details: h(520, 930),
  nav: h(700, 930),
} as const;

/** 逐个出现的序列里，相邻两个的间隔 */
export const SPEAR_STEP_MS = 55;
export const LETTER_STEP_MS = 55;
export const ORBIT_STEP_MS = 90;

export const WORDMARK = "CANTO";

export const SPLASH_TIMING = {
  stillMs: STILL_MS,
  handoffMs: HANDOFF_MS,
  endMs: HANDOFF_MS + 930,
  /** 徽标成形之前跳过就直接淡出，免得半成品飞出去 */
  formedMs: SPLASH_CUES.bandOpen.end,
  /** 成形之后跳过：快进到首页 */
  skipRate: 5,
  /** 一帧超过它算卡住；偶尔卡一下时只走这么多，动作会顿一下但不会跳过去 */
  stallMs: 50,
  /** 每帧都卡的机器照实际时间走，但一步最多这么多 */
  slowStepMs: 400,
  /** 开跑前要求连续流畅的时长，和最多等多久 */
  warmupCalmMs: 20,
  warmupLimitMs: 1000,
  /** 主界面画好的判定，和最多等多久 */
  revealCalmMs: 100,
  revealLimitMs: 2000,
  /** 减少动态效果：静止构图停留的时长 */
  reducedHoldMs: 1200,
  fadeMs: 220,
} as const;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export const progress = (t: number, c: SplashCue, delay = 0): number =>
  clamp01((t - c.at - delay) / (c.end - c.at));

/** 先快后慢，稳稳停住 */
export const settle = (x: number): number => 1 - (1 - x) ** 4;
/** 慢起慢停 */
export const glide = (x: number): number => (x < 0.5 ? 8 * x ** 4 : 1 - (2 - 2 * x) ** 4 / 2);

/** 这一帧该往前走多少：见 stallMs / slowStepMs */
export function stepFor(gap: number, previousGap: number): number {
  const { stallMs, slowStepMs } = SPLASH_TIMING;
  if (gap <= stallMs) return Math.max(0, gap);
  return previousGap > stallMs ? Math.min(gap, slowStepMs) : stallMs;
}
