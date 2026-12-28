import type { CSSProperties } from "react";

/**
 * Canto 开屏时间轴 —— 整条编排按 112 BPM 对齐。
 *
 * 单位是「半拍」（HALF_BEAT_MS ≈ 268ms）：所有 cue 的起点都落在 1/4 半拍格上
 * （即 1/8 拍），这样画面上每一次落位、伸出、拧紧都踩在节拍上。
 * 改节奏只改这里；组件把 cue 换算成 CSS 变量 --t / --len，关键帧本身不写时间。
 */

export const SPLASH_BPM = 112;
export const BEAT_MS = 60000 / SPLASH_BPM;
export const HALF_BEAT_MS = BEAT_MS / 2;

export interface SplashCue {
  /** 起点（半拍） */
  at: number;
  /** 时长（半拍） */
  len: number;
}

const cue = (at: number, len: number): SplashCue => ({ at, len });

/** 第 1 幕：纸、网格、基准轴 */
const ACT_AXIS = {
  frame: cue(0, 1.5),
  grid: cue(0, 1.75),
  axisH: cue(0.25, 2),
  axisV: cue(0.5, 1.75),
  reticle: cue(1, 1),
} as const;

/** 第 2 幕：斜杠切入 + 三组基本形滑入落位（与网格收尾重叠） */
const ACT_FORM = {
  bar: cue(1.25, 1.75),
  disc: cue(1.25, 1.75),
  /** 内孔落下后停在开口外侧（第 3 半拍），等切削开始 */
  hole: cue(1.75, 1.25),
  squares: cue(2, 1.75),
  /** 尺寸标注在内孔停稳时出现，切削进行中淡出 */
  holeLabel: cue(3, 1.25),
} as const;

/** 第 3 幕：布尔相减出月牙、光矛展开、轨道描出 */
const ACT_CUT = {
  carve: cue(3.25, 1.25),
  crescent: cue(4.5, 0.5),
  /** 真月牙盖上之后，用来切削的两枚圆退场 */
  lunaOut: cue(5, 0.5),
  /** 正中光矛的起点；之后向两侧每展开一级晚 SPEAR_STEP 半拍 */
  spears: cue(3.75, 1.5),
  orbits: cue(3.75, 1.75),
} as const;

/** 第 4 幕：拧紧、网格淡出、斜杠变下划线 */
const ACT_LOCK = {
  barMorph: cue(5, 1.5),
  stars: cue(5.25, 1.25),
  ghost: cue(5.25, 1.5),
  transientOut: cue(5.25, 0.75),
  /** 角标、步骤索引、节拍数退场：最后只留徽标、字标、副标题 */
  chromeOut: cue(6.25, 1.25),
} as const;

/** 第 5 幕：字标与说明 */
const ACT_TYPE = {
  /** 斜杠快落稳时，下划线从它底下继续延展到与字标同宽 */
  underline: cue(6.25, 1),
  /** 延展完成后斜杠退场，只留一条线，避免两层叠出 1px 接缝 */
  barOut: cue(7.25, 0.25),
  /** 下划线落稳（第 6.5 半拍）后第一个字母才升起；之后每个字母晚 LETTER_STEP 半拍 */
  letters: cue(6.5, 1.75),
  caption: cue(7.75, 1.5),
  /** 鼓点：最后一个字母落定时，光晕亮起，光矛从正中向两侧依次一振 */
  pulse: cue(7.75, 1.25),
} as const;

export const SPLASH_CUES = {
  ...ACT_AXIS,
  ...ACT_FORM,
  ...ACT_CUT,
  ...ACT_LOCK,
  ...ACT_TYPE,
} as const;

export type SplashCueName = keyof typeof SPLASH_CUES;

export const SPEAR_STEP = 0.25;
export const LETTER_STEP = 0.25;
export const PULSE_STEP = 0.125;
export const WORDMARK = "CANTO";

/** 每个基本形落位时在网格交点闪一次的「+」定位记号 */
export const LOCK_MARK_LEN = 1;

/** 角落步骤索引：每一步在对应 cue 亮起 */
export const SPLASH_STEPS = [
  { id: "axis", label: "AXIS", at: ACT_AXIS.axisH.at },
  { id: "form", label: "FORM", at: ACT_FORM.disc.at },
  { id: "cut", label: "CUT", at: ACT_CUT.carve.at },
  { id: "lock", label: "LOCK", at: ACT_LOCK.stars.at },
  { id: "type", label: "TYPE", at: ACT_TYPE.letters.at },
] as const;

/** 所有动作结束的时刻：画面从此静止，主界面在这时开始在开屏底下绘制 */
export const SPLASH_REVEAL_HALF_BEATS = 9.5;

/** 完整构图至少静止约 400ms；退场从这里开始（主界面没画好会再等） */
export const SPLASH_TOTAL_HALF_BEATS = 11;

/** 月牙成形之前跳过 → 用淡出而非裂开，避免看到半成品被劈开 */
export const SPLASH_SPLIT_READY_HALF_BEATS = ACT_CUT.crescent.at + ACT_CUT.crescent.len;

export const toMs = (halfBeats: number): number => Math.round(halfBeats * HALF_BEAT_MS);

export const SPLASH_TIMING = {
  fullMs: toMs(SPLASH_TOTAL_HALF_BEATS),
  revealMs: toMs(SPLASH_REVEAL_HALF_BEATS),
  splitReadyMs: toMs(SPLASH_SPLIT_READY_HALF_BEATS),
  /** 起步阶段两帧间隔超过它就算卡住，倒回第 0 帧 */
  stallMs: 100,
  /** 开跑前要求连续流畅的时长（约两帧） */
  warmupCalmMs: 20,
  /** 连续流畅这么久，才认为已经稳定 */
  settledMs: 100,
  /** 起步等待的上限，避免慢机器一直停在开头 */
  settleLimitMs: 1000,
  /** 退场起步的卡顿判定与等待上限 */
  exitStallMs: 60,
  exitSettleLimitMs: 400,
  /** 退场前等主界面画好的上限 */
  revealLimitMs: 2000,
  /** reduced-motion：静态构图停留时长 */
  reducedHoldMs: 1200,
  /** 纸面沿横向基准线上下拉开，徽标飞向首页小 logo */
  splitExitMs: 800,
  /** 退场时先淡出字标，纸面晚这么久再拉开 */
  splitDelayMs: 160,
  /** 落地时首页小 logo 轻弹一下 */
  landBounceMs: 220,
  /** 早期跳过 / reduced-motion 的淡出 */
  fadeExitMs: 320,
} as const;

/** 一个元素在第 index 个错拍上的 cue（光矛、字母等逐个出现的序列） */
export function staggerCue(base: SplashCue, index: number, step: number): SplashCue {
  return { at: base.at + index * step, len: base.len };
}

type CueVars = CSSProperties & { "--t": string; "--len": string };

/** 把 cue 写成 CSS 变量；关键帧时序全部由 --t / --len 驱动 */
export function cueVars(c: SplashCue): CueVars {
  return { "--t": `${toMs(c.at)}ms`, "--len": `${toMs(c.len)}ms` };
}

/** 所有 cue（含展开后的错拍序列）的结束点，供测试与时长校验使用 */
export function listAllCueEnds(spearOrders: readonly number[]): number[] {
  const ends = Object.values(SPLASH_CUES).map((c) => c.at + c.len);
  spearOrders.forEach((order) => {
    const c = staggerCue(SPLASH_CUES.spears, order, SPEAR_STEP);
    ends.push(c.at + c.len);
    const p = staggerCue(SPLASH_CUES.pulse, order, PULSE_STEP);
    ends.push(p.at + p.len);
  });
  for (let i = 0; i < WORDMARK.length; i++) {
    const c = staggerCue(SPLASH_CUES.letters, i, LETTER_STEP);
    ends.push(c.at + c.len);
  }
  return ends;
}
