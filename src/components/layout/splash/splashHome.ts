import type { Box, SplashInk, SplashLanding } from "./splashPainter";
import {
  HANDOFF_CUES as H,
  SPLASH_TIMING,
  WORDMARK,
  glide,
  progress,
  settle,
  type SplashCue,
} from "./splashTimeline";

/** 开屏怎样变成真正的首页：量落点，再让首页的每样东西按节拍入场 */

/** 曲库还没读出来时首页是空的，值为 pending */
const HOME = '[data-canto-home]:not([data-canto-home="pending"])';
const LOGO = "[data-canto-home-logo]";

export const boxOf = (el: Element): Box => {
  const { left, top, width, height } = el.getBoundingClientRect();
  return { x: left, y: top, width, height };
};

export const isHomePending = (): boolean =>
  document.querySelector('[data-canto-home="pending"]') !== null;

/** 浏览器把 logo 画在整像素上，落点跟着对齐，交接时才不会挪一下 */
const snap = (value: number) => {
  const ratio = window.devicePixelRatio || 1;
  return Math.round(value * ratio) / ratio;
};
const snappedBox = (el: Element): Box => {
  const box = boxOf(el);
  return { ...box, x: snap(box.x), y: snap(box.y) };
};

/** 字标每个字母实际排在哪儿：浏览器会微调字距，自己算会差一两个像素 */
function letterLefts(text: Node): number[] {
  const range = document.createRange();
  return Array.from(text.textContent ?? "", (_, i) => {
    range.setStart(text, i);
    range.setEnd(text, i + 1);
    return range.getBoundingClientRect().left;
  });
}

function isVisible(el: Element): boolean {
  if (el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) === false) {
    return false;
  }
  const { width, height } = boxOf(el);
  return width > 0 && height > 0;
}

/**
 * 整个露在窗口里。留 1 像素余地：屏幕缩放 125% / 150% 时元素尺寸带小数，
 * 而 innerWidth 是取整过的，严格比较会把好好的元素判成出界。
 */
function isOnScreen(el: Element): boolean {
  const { x, y, width, height } = boxOf(el);
  return (
    isVisible(el) &&
    x >= -1 &&
    y >= -1 &&
    x + width <= window.innerWidth + 1 &&
    y + height <= window.innerHeight + 1
  );
}

/**
 * 只要左上角的 logo 看得见就飞过去：播放器会记住上次停在哪一页，启动时不一定是首页。
 * 看不见（全屏歌词等）才返回 null，改为淡出。
 */
export function measureLanding(ctx: CanvasRenderingContext2D): SplashLanding | null {
  const home = document.querySelector(HOME);
  const logo = document.querySelector(`${LOGO} svg`);
  if (!logo || !isOnScreen(logo)) return null;
  const style = getComputedStyle(logo.closest(LOGO)!);
  const landing = {
    isHome: home !== null && isVisible(home),
    logo: snappedBox(logo),
    // 播放页的 logo 压在色块上，印成单色（TopBar.module.css）
    mark: getComputedStyle(logo).filter === "none" ? TERRA_TEXT : style.color,
    text: style.color,
  };
  const text = document.querySelector(`${LOGO} span`);
  if (text?.textContent !== WORDMARK || !isOnScreen(text)) {
    return { ...landing, wordmark: null };
  }
  const fontSize = parseFloat(style.fontSize);
  const box = boxOf(text);
  ctx.save();
  ctx.font = `${style.fontWeight} ${fontSize}px ${style.fontFamily}`;
  const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = ctx.measureText("C");
  ctx.restore();
  return {
    ...landing,
    wordmark: {
      baseline: box.y + (box.height - ascent - descent) / 2 + ascent,
      fontSize,
      letters: letterLefts(text.firstChild!),
    },
  };
}

/** 夜里色带压暗一点，不刺眼 */
const NIGHT_BAND = 0.82;
const TERRA = [217, 119, 87];
const TERRA_TEXT = `rgb(${TERRA.join()})`;
const PAPER_LIGHT = "#f5f1e8";

export function readInk(): SplashInk {
  const root = document.documentElement;
  const style = getComputedStyle(root);
  const channels = (name: string, fallback: number[]) => {
    const value = style.getPropertyValue(name).trim().split(/\s+/).map(Number);
    return value.length === 3 && value.every(Number.isFinite) ? value : fallback;
  };
  const isNight = root.classList.contains("dark");
  const paper = channels("--c-paper", [245, 241, 232]);
  const band = isNight
    ? TERRA.map((value, i) => Math.round(value * NIGHT_BAND + paper[i] * (1 - NIGHT_BAND)))
    : TERRA;
  return {
    paper: `rgb(${paper.join()})`,
    mark: isNight ? "rgb(226,132,100)" : TERRA_TEXT,
    band: `rgb(${band.join()})`,
    knockout: PAPER_LIGHT,
  };
}

export interface HomeEntrance {
  seek(t: number): void;
  finish(): void;
}

type PoseProperty = "opacity" | "clipPath" | "translate" | "rotate";
type Pose = (k: number) => Partial<Record<PoseProperty, string>>;

/**
 * 首页的入场。每一帧跟着开屏的时钟写行内样式，两边不会错开；
 * finish 之后全部还原，不在首页上留下任何痕迹。
 */
export function enterHome(): HomeEntrance {
  const moves: { el: HTMLElement; cue: SplashCue; ease: (x: number) => number; pose: Pose }[] = [];
  const add = (
    selector: string,
    cue: SplashCue,
    pose: Pose,
    ease: (x: number) => number = settle
  ) => {
    document.querySelectorAll<HTMLElement>(selector).forEach((el) => {
      moves.push({ el, cue, ease, pose });
    });
  };
  const fadeUp: Pose = (k) => ({
    opacity: String(k),
    translate: `0 ${(14 * (1 - k)).toFixed(2)}px`,
  });

  // 首页色带从正中那根细线展开（自带旋转，用独立的 scale 属性不会冲掉它）
  add(
    `${HOME} [data-fly="field"]`,
    H.band,
    (k) => ({ clipPath: `inset(${(50 * (1 - k)).toFixed(3)}% 0)` }),
    glide
  );
  add(
    `${HOME} [data-fly="disc"]`,
    H.disc,
    (k) => ({ clipPath: `circle(${(50 * k).toFixed(3)}%)` }),
    glide
  );
  add(`${HOME} [data-fly="disc"]`, { at: H.disc.at, end: SPLASH_TIMING.endMs }, (k) => ({
    rotate: `${(-1.1 * (1 - k)).toFixed(4)}rad`,
  }));
  // 歌名从横线后面升起：往下挪多少，就从底下裁掉多少
  add(`${HOME} [data-fly="title"]`, H.title, (k) => ({
    translate: `0 ${(130 * (1 - k)).toFixed(3)}%`,
    clipPath: `inset(-30% -30% calc(${(130 * (1 - k)).toFixed(3)}% - 16px) -30%)`,
  }));
  add(
    `${HOME} [data-canto-home-rule]`,
    H.ruleGrow,
    (k) => ({ clipPath: `inset(0 0 ${(80 * (1 - k)).toFixed(2)}% 0)`, opacity: k > 0 ? "1" : "0" }),
    glide
  );
  add(
    `${HOME} [data-fly="home-side"] > :not([data-fly="title"], [data-canto-home-rule])`,
    H.details,
    fadeUp
  );
  add(`${HOME} [data-fly="home-next"], ${HOME} [data-fly="home-clock"]`, H.details, fadeUp);
  add(`header :has(> ${LOGO}) > :not(${LOGO})`, H.nav, (k) => ({ opacity: String(k) }));
  // 飞行期间藏起真 logo，落定的瞬间由它接上，不会同时看到两个
  add(`${LOGO} > *`, { at: SPLASH_TIMING.endMs, end: SPLASH_TIMING.endMs + 1 }, () => ({
    opacity: "0",
  }));

  return {
    seek(t) {
      for (const { el, cue, ease, pose } of moves) {
        Object.assign(el.style, pose(ease(progress(t, cue))));
      }
    },
    finish() {
      // 只收回自己写的几项：歌名的字号也写在行内样式里，不能动
      for (const { el, pose } of moves) {
        for (const property of Object.keys(pose(1)) as PoseProperty[]) el.style[property] = "";
        if (!el.getAttribute("style")) el.removeAttribute("style");
      }
    },
  };
}
