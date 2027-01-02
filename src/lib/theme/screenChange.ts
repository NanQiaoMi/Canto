import { flushSync } from "react-dom";
import { getUiShellSnapshot, isAnyPanelOpen } from "@/store/actions/shellActions";

type ViewTransitionLike = {
  ready: Promise<unknown>;
  finished: Promise<unknown>;
  skipTransition: () => void;
};
type ScreenDocument = Document & {
  startViewTransition?: (update: () => void | Promise<void>) => ViewTransitionLike;
};

/**
 * wipe 斜扫：换歌。travel 搬家：首页、播放页、全屏歌词、曲库之间。
 * iris 收圆：进出可视化。cover 放大：从歌单封面进歌单页。
 * paper 翻面：白天和夜间。
 * 样式在 app/screenChange.css，按 html 上的这个属性选用。
 */
export type ScreenChange = "wipe" | "travel" | "iris" | "cover" | "paper";
const ATTRIBUTE = "data-screen-change";
const DESTINATION = "data-travel-to";

let running: ViewTransitionLike | null = null;

/** 浏览器支持、没要求减少动态效果，而且画面真的有人在看 */
export function canAnimate(): boolean {
  if (typeof document === "undefined" || document.hidden) return false;
  if (typeof (document as ScreenDocument).startViewTransition !== "function") return false;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
  return document.querySelector('[data-testid="canto-splash-screen"]') === null;
}

/** 换歌的斜扫只在首页和播放页放；可视化、曲库、开着面板时直接换 */
export function canAnimateScreen(): boolean {
  if (!canAnimate() || isAnyPanelOpen()) return false;
  const { currentView } = getUiShellSnapshot();
  return window.location.pathname === "/" && (currentView === "home" || currentView === "player");
}

/** 整屏动画放完（没有在放就立刻）。换大图之类的重活等它，免得中途顿一下 */
export const whenScreenSettled = (): Promise<unknown> =>
  running?.finished.catch(() => undefined) ?? Promise.resolve();

/** 立刻收尾，露出真正的画面 */
export function finishScreenChange(): void {
  running?.skipTransition();
}

/**
 * 动画期间浏览器只显示截图，点击会落空（目标变成 html）。
 * 所以这一下先收尾，等真正的画面露出来，再补点到原来的位置。
 */
function handleClickDuring(event: MouseEvent): void {
  if (!running || event.target !== document.documentElement) return;
  const { clientX, clientY } = event;
  event.stopPropagation();
  const { finished } = running;
  finishScreenChange();
  void finished
    .catch(() => undefined)
    .then(() =>
      document
        .elementFromPoint(clientX, clientY)
        ?.dispatchEvent(
          new MouseEvent("click", { bubbles: true, cancelable: true, clientX, clientY })
        )
    );
}

export interface ScreenChangeOptions {
  /** 新页面已经排好、动画还没开始时调用，用来量新位置 */
  onUpdated?: () => void;
  /** 换到另一个网址时去哪边：唱片在两边的大小和层次不同，样式要分方向 */
  to?: "library" | "stage";
}

/**
 * 拍下旧画面，执行 update，再动到新画面。上一次没动完就直接收尾，不排队。
 * update 返回 Promise 时（换网址），画面停在旧样子，等它完成再开始动。
 */
export function changeScreen(
  kind: ScreenChange,
  update: () => void | Promise<void>,
  { onUpdated, to }: ScreenChangeOptions = {}
): void {
  finishScreenChange();
  const root = document.documentElement;
  root.setAttribute(ATTRIBUTE, kind);
  if (to) root.setAttribute(DESTINATION, to);
  else root.removeAttribute(DESTINATION);
  document.addEventListener("click", handleClickDuring, true);
  const transition = (document as ScreenDocument).startViewTransition!(() => {
    const pending = flushSync(update);
    if (pending) return pending.then(onUpdated);
    onUpdated?.();
  });
  running = transition;
  transition.ready.catch(() => undefined);
  transition.finished
    .catch(() => undefined)
    .finally(() => {
      if (running !== transition) return;
      running = null;
      root.removeAttribute(ATTRIBUTE);
      root.removeAttribute(DESTINATION);
      document.removeEventListener("click", handleClickDuring, true);
    });
}
