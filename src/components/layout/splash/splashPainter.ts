import {
  CANTO_LUNE,
  CANTO_SPEAR_ANATOMY,
  CANTO_STAR_NODE_PATHS,
  CANTO_TAPERED_ORBIT_PATHS,
} from "../cantoEmblemGeometry";
import { CANTO_CRESCENT_PATH, CANTO_EMBLEM_CENTER } from "../cantoEmblemPaths";
import {
  HANDOFF_CUES as H,
  LETTER_STEP_MS,
  ORBIT_STEP_MS,
  SPEAR_STEP_MS,
  SPLASH_CUES as C,
  SPLASH_TIMING,
  WORDMARK,
  glide,
  progress,
  settle,
} from "./splashTimeline";

/**
 * 开屏的一帧画面，由时刻 t 完全决定。
 *
 * 徽标和字标只有一种画法，画两遍：色带外用陶土橙，色带内镂空成纸白。
 * 长度单位：以唱片中心为原点，唱片半径 = DISC_RADIUS；和首页唱片同心同大。
 */

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SplashStage {
  width: number;
  height: number;
  /** 首页唱片 */
  disc: { x: number; y: number; radius: number };
  /** 首页的粗横线（进度条） */
  rule: Box;
}

export interface SplashLanding {
  /** 底下是首页：色带、唱片、横线原地接上；别的页面只飞徽标和字标，纸面淡去 */
  isHome: boolean;
  /** 落定后 logo 与小字标的颜色 */
  mark: string;
  text: string;
  /** 左上角 logo 的图形 */
  logo: Box;
  /** logo 旁的小字标；窗口太窄看不到时没有 */
  wordmark: { baseline: number; fontSize: number; /** 每个字母的左边 */ letters: number[] } | null;
}

export interface SplashInk {
  paper: string;
  /** 徽标、字标、横线 */
  mark: string;
  band: string;
  /** 色带里镂空的颜色 */
  knockout: string;
}

export const DISC_RADIUS = 305;
/** 徽标 0..100 坐标放大到舞台单位 */
const EMBLEM_SCALE = 6.2;
/** 与首页色带同宽（唱片直径的 46%）、同角度 */
const BAND_WIDTH = DISC_RADIUS * 2 * 0.46;
const BAND_ANGLE = (-42 * Math.PI) / 180;
const BAND_HAIRLINE = 1.6;
const CLOSE_UP = 8.5;
const RULE_THIN = 2;
const LANDING_COLOR = { at: H.wordmark.end - 260, end: H.wordmark.end };
const TAU = Math.PI * 2;
const O = CANTO_EMBLEM_CENTER;

const HOLE_RADIUS = CANTO_LUNE.hole.r * EMBLEM_SCALE;
const LUNE_X = (CANTO_LUNE.disc.cx - O.x) * EMBLEM_SCALE;
const LUNE_RADIUS = CANTO_LUNE.disc.r * EMBLEM_SCALE;
/** 切刀（圆孔）从这么远的右边移过来 */
const CUT_FROM = 235;

const spearSpread = ({ x, y }: { x: number; y: number }) => Math.abs(Math.atan2(y - O.y, O.x - x));
/** 从正中（正西）向两侧展开，对称的两根同时长出 */
const SPEARS = CANTO_SPEAR_ANATOMY.map((spear) => ({
  d: spear.d,
  order: new Set(
    CANTO_SPEAR_ANATOMY.map((other) => spearSpread(other.base))
      .filter((spread) => spread < spearSpread(spear.base) - 0.09)
      .map((spread) => Math.round(spread / 0.09))
  ).size,
}));
const ORBITS = [
  { d: CANTO_TAPERED_ORBIT_PATHS.outer, halfAngle: 122, opacity: 1 },
  { d: CANTO_TAPERED_ORBIT_PATHS.inner, halfAngle: 109, opacity: 0.88 },
];

/** 徽标用到的全部路径，测试用它保证和 Logo 一致 */
export const SPLASH_EMBLEM_PATHS: readonly string[] = [
  ...ORBITS.map((orbit) => orbit.d),
  CANTO_CRESCENT_PATH,
  ...SPEARS.map((spear) => spear.d),
  ...CANTO_STAR_NODE_PATHS.map((star) => star.d),
];

const TURNS = 26;
const STEPS_PER_TURN = 80;
const GROOVE_POINTS = TURNS * STEPS_PER_TURN + 1;
const GROOVE_GAP = LUNE_RADIUS / TURNS;

/** 一整根螺旋刻线，粗细随光变化；每帧只算一次，画两遍 */
function createGrooves() {
  const cos = new Float32Array(GROOVE_POINTS);
  const sin = new Float32Array(GROOVE_POINTS);
  const half = new Float32Array(GROOVE_POINTS);
  const radius = new Float32Array(GROOVE_POINTS);
  for (let i = 0; i < GROOVE_POINTS; i++) {
    const angle = (i / STEPS_PER_TURN) * TAU;
    cos[i] = Math.cos(angle);
    sin[i] = Math.sin(angle);
    radius[i] = (LUNE_RADIUS * i) / (GROOVE_POINTS - 1);
  }
  return {
    light(t: number) {
      const beam = -1.15 + 2.5 * settle(progress(t, C.light));
      const grow = settle(progress(t, C.grooves));
      const solid = glide(progress(t, C.solid));
      for (let i = 0; i < GROOVE_POINTS; i++) {
        const angle = (i / STEPS_PER_TURN) * TAU;
        const facing = Math.abs(Math.cos(angle - beam - 0.12 * Math.sin(radius[i] * 0.09)));
        const width = (0.09 + 0.74 * facing ** 7) * (1 - solid) + 1.06 * solid;
        half[i] = (GROOVE_GAP * grow * width) / 2;
      }
    },
    trace(ctx: CanvasRenderingContext2D) {
      ctx.beginPath();
      for (let i = 0; i < GROOVE_POINTS; i++) {
        const r = radius[i] + half[i];
        ctx.lineTo(r * cos[i], r * sin[i]);
      }
      for (let i = GROOVE_POINTS - 1; i >= 0; i--) {
        const r = Math.max(0, radius[i] - half[i]);
        ctx.lineTo(r * cos[i], r * sin[i]);
      }
    },
  };
}

const mix = (from: number, to: number, k: number) => from + (to - from) * k;
/** 缩放按比例走，看起来才匀速 */
const mixScale = (from: number, to: number, k: number) => from * (to / from) ** k;
/** 飞行时先抬起来一点，路线是一道浅弧 */
const lift = (k: number) => k * 0.8 + 0.2 * Math.sin((k * Math.PI) / 2);

const wordFont = (size: number) => `400 ${size}px Outfit, "Century Gothic", sans-serif`;

export interface SplashPainter {
  /** landing 不为空才会离开静止画面，去变成首页 */
  paint(t: number, stage: SplashStage, ink: SplashInk, landing: SplashLanding | null): void;
}

export function createSplashPainter(
  ctx: CanvasRenderingContext2D,
  pixelRatio: number
): SplashPainter {
  const grooves = createGrooves();
  const crescent = new Path2D(CANTO_CRESCENT_PATH);
  const spears = SPEARS.map((spear) => ({ ...spear, path: new Path2D(spear.d) }));
  const orbits = ORBITS.map((orbit) => ({ ...orbit, path: new Path2D(orbit.d) }));
  const stars = CANTO_STAR_NODE_PATHS.map((star) => ({ ...star, path: new Path2D(star.d) }));

  const toScreen = () => ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

  /** 舞台坐标 + 开场的镜头：从刻线特写拉远到全景 */
  const toStage = (t: number, { width, height, disc }: SplashStage) => {
    const pull = glide(progress(t, C.camera));
    const unit = disc.radius / DISC_RADIUS;
    const closeUp = Math.max(CLOSE_UP, (CLOSE_UP * Math.max(width / 1280, height / 720)) / unit);
    const zoom = mixScale(closeUp, 1, pull) * unit;
    toScreen();
    ctx.translate(mix(width / 2, disc.x, pull), mix(height / 2, disc.y, pull));
    ctx.scale(zoom, zoom);
    ctx.translate(87 * (1 - pull), 34 * (1 - pull));
  };

  const traceBand = (from: number, length: number, top: number, thickness: number) => {
    ctx.rotate(BAND_ANGLE);
    ctx.beginPath();
    ctx.rect(from, top, length, thickness);
    ctx.rotate(-BAND_ANGLE);
  };

  const paintRecord = (t: number) => {
    ctx.save();
    if (t > C.cut.at) {
      const x = CUT_FROM * (1 - glide(progress(t, C.cut)));
      ctx.beginPath();
      ctx.rect(-9999, -9999, 19998, 19998);
      ctx.moveTo(x + HOLE_RADIUS, 0);
      ctx.arc(x, 0, HOLE_RADIUS, 0, TAU, true);
      ctx.clip();
    }
    ctx.translate(LUNE_X, 0);
    grooves.trace(ctx);
    ctx.fill();
    ctx.restore();
  };

  const paintEmblem = (t: number) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(-200, -200, 400, 400);
    ctx.moveTo(CANTO_LUNE.hole.r, 0);
    ctx.arc(0, 0, CANTO_LUNE.hole.r, 0, TAU, true);
    ctx.clip();
    for (const { path, order } of spears) {
      const grown = progress(t, C.spears, order * SPEAR_STEP_MS);
      if (grown === 0) continue;
      const scale = mix(0.36, 1, settle(grown));
      ctx.save();
      ctx.scale(scale, scale);
      ctx.translate(-O.x, -O.y);
      ctx.fill(path);
      ctx.restore();
    }
    orbits.forEach(({ path, halfAngle, opacity }, i) => {
      const drawn = glide(progress(t, C.orbits, i * ORBIT_STEP_MS));
      if (drawn === 0) return;
      const reach = (halfAngle * drawn * Math.PI) / 180;
      ctx.save();
      ctx.globalAlpha = opacity;
      if (drawn < 1) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 40, Math.PI - reach, Math.PI + reach);
        ctx.clip();
      }
      ctx.translate(-O.x, -O.y);
      ctx.fill(path);
      ctx.restore();
    });
    const lit = settle(progress(t, C.stars));
    if (lit > 0) {
      for (const { path, cx, cy } of stars) {
        ctx.save();
        ctx.translate(cx - O.x, cy - O.y);
        ctx.scale(lit, lit);
        ctx.translate(-cx, -cy);
        ctx.fill(path);
        ctx.restore();
      }
    }
    ctx.restore();
    if (t >= C.cut.end) {
      ctx.translate(-O.x, -O.y);
      ctx.fill(crescent);
    }
  };

  const paintMark = (
    t: number,
    color: string,
    stage: SplashStage,
    landing: SplashLanding | null
  ) => {
    ctx.save();
    ctx.fillStyle = color;
    if (t < C.cut.end) {
      toStage(t, stage);
      paintRecord(t);
    }
    if (t > C.orbits.at) {
      const { disc } = stage;
      const size = (EMBLEM_SCALE * disc.radius) / DISC_RADIUS;
      const k = landing ? glide(progress(t, H.emblem)) : 0;
      const landedSize = landing ? landing.logo.width / 100 : size;
      const landedX = landing ? landing.logo.x + O.x * landedSize : disc.x;
      const landedY = landing ? landing.logo.y + O.y * landedSize : disc.y;
      toScreen();
      ctx.translate(mix(disc.x, landedX, k), mix(disc.y, landedY, lift(k)));
      const scale = mixScale(size, landedSize, k);
      ctx.scale(scale, scale);
      paintEmblem(t);
    }
    ctx.restore();
  };

  /** 字标：疏排到与横线同宽，从横线后面升起 */
  const paintWordmark = (
    t: number,
    color: string,
    { rule, disc }: SplashStage,
    landing: SplashLanding | null
  ) => {
    if (t < C.letters.at) return;
    const size = Math.min(disc.radius * 0.29, rule.width * 0.168);
    ctx.save();
    toScreen();
    ctx.fillStyle = color;
    ctx.font = wordFont(size);
    const letters = [...WORDMARK];
    const widths = letters.map((letter) => ctx.measureText(letter).width);
    const spacing =
      (rule.width - widths.reduce((sum, width) => sum + width, 0)) / (letters.length - 1);
    const baseline = rule.y - size * 0.26;
    const target = landing?.wordmark ?? null;
    const k = target ? glide(progress(t, H.wordmark)) : 0;
    const sink = landing && !target ? glide(progress(t, H.wordmark)) : 0;
    if (target && k > 0) {
      const scale = mixScale(1, target.fontSize / size, k);
      ctx.translate(mix(rule.x, target.letters[0], k), mix(baseline, target.baseline, lift(k)));
      ctx.scale(scale, scale);
    } else {
      ctx.beginPath();
      ctx.rect(rule.x - size, baseline - size * 1.2, rule.width + size * 2, size * 1.4);
      ctx.clip();
      ctx.translate(rule.x, baseline);
    }
    let x = 0;
    letters.forEach((letter, i) => {
      const hidden = 1 - settle(progress(t, C.letters, i * LETTER_STEP_MS)) + sink;
      const landedX = target
        ? ((target.letters[i] - target.letters[0]) * size) / target.fontSize
        : x;
      ctx.fillText(letter, mix(x, landedX, k), hidden * size * 1.3);
      x += widths[i] + spacing;
    });
    ctx.restore();
  };

  const paintRule = (t: number, color: string, { rule }: SplashStage, isLeaving: boolean) => {
    const drawn = glide(progress(t, C.rule));
    if (drawn === 0) return;
    const thickness = isLeaving
      ? mix(RULE_THIN, rule.height, glide(progress(t, H.ruleGrow)))
      : RULE_THIN;
    const left = isLeaving ? 1 - glide(progress(t, H.ruleRetract)) : 1;
    toScreen();
    ctx.fillStyle = color;
    ctx.fillRect(rule.x, rule.y, rule.width * drawn * left, thickness);
  };

  return {
    paint(t, stage, ink, landing) {
      const { width, height, disc } = stage;
      const unit = disc.radius / DISC_RADIUS;
      const isLeaving = landing !== null && t > SPLASH_TIMING.handoffMs;
      const flight = isLeaving ? landing : null;
      const isGoingHome = flight?.isHome ?? false;
      /** 去别的页面时，纸面、色带、横线一起淡掉 */
      const sheet = flight && !isGoingHome ? 1 - glide(progress(t, H.sheet)) : 1;
      toScreen();
      ctx.clearRect(0, 0, width, height);
      if (flight && !isGoingHome) {
        ctx.globalAlpha = sheet;
        ctx.fillStyle = ink.paper;
        ctx.fillRect(0, 0, width, height);
      }
      if (t < C.cut.end) grooves.light(t);

      const reach = (Math.hypot(width, height) / unit) * 1.05;
      const bandLength = reach * 2 * glide(progress(t, C.bandLine));
      const bandWidth = mix(BAND_HAIRLINE, BAND_WIDTH, glide(progress(t, C.bandOpen)));
      /** 首页自己的色带从正中展开，开屏的橙色只剩两边 */
      const opened = isGoingHome ? BAND_WIDTH * glide(progress(t, H.band)) : 0;
      const recordRadius = isGoingHome ? DISC_RADIUS * glide(progress(t, H.disc)) : 0;

      if (bandLength > 0) {
        toStage(t, stage);
        ctx.fillStyle = ink.band;
        if (opened === 0) {
          traceBand(-reach, bandLength, -bandWidth / 2, bandWidth);
          ctx.fill();
        } else if (opened < BAND_WIDTH) {
          // 往里多盖一点，和首页的色带之间不露缝
          const edge = (BAND_WIDTH - opened) / 2 + 1 / unit;
          traceBand(-reach, bandLength, -BAND_WIDTH / 2, edge);
          ctx.fill();
          traceBand(-reach, bandLength, BAND_WIDTH / 2 - edge, edge);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      if (recordRadius > 0) {
        // 让出首页唱片的位置
        toStage(t, stage);
        ctx.globalCompositeOperation = "destination-out";
        ctx.beginPath();
        ctx.arc(0, 0, recordRadius, 0, TAU);
        ctx.fill();
        ctx.globalCompositeOperation = "source-over";
      }

      const paintForeground = (mark: string, text: string, rule: string) => {
        paintMark(t, mark, stage, flight);
        paintWordmark(t, text, stage, flight);
        ctx.globalAlpha = sheet;
        paintRule(t, rule, stage, isGoingHome);
        ctx.globalAlpha = 1;
      };
      const faded = (1 - sheet) * 100;
      /** 去首页时快落定才换色；别的页面底色不一样，纸面一淡就换，否则会融进底下的色块 */
      const landed = isGoingHome ? progress(t, LANDING_COLOR) * 100 : faded;
      const mixInk = (from: string, to: string, percent: number) =>
        percent > 0 ? `color-mix(in srgb, ${to} ${percent.toFixed(1)}%, ${from})` : from;
      const mark = mixInk(ink.mark, flight?.mark ?? ink.mark, landed);
      const text = mixInk(ink.mark, flight?.text ?? ink.mark, landed);
      ctx.save();
      if (bandLength > 0) {
        // 色带外：整屏减去色带
        toStage(t, stage);
        traceBand(-reach, bandLength, -bandWidth / 2, bandWidth);
        ctx.rect(-reach * 2, -reach * 2, reach * 4, reach * 4);
        ctx.clip("evenodd");
      }
      paintForeground(mark, text, ink.mark);
      ctx.restore();
      if (bandLength > 0) {
        ctx.save();
        toStage(t, stage);
        traceBand(-reach, bandLength, -bandWidth / 2, bandWidth);
        ctx.clip();
        paintForeground(
          mixInk(ink.knockout, mark, faded),
          mixInk(ink.knockout, text, faded),
          ink.knockout
        );
        ctx.restore();
      }
    },
  };
}
