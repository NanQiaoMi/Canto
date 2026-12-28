import { flushSync } from "react-dom";
import { getUiShellSnapshot, isAnyPanelOpen } from "@/store/actions/shellActions";

type ViewTransitionLike = {
  ready: Promise<unknown>;
  finished: Promise<unknown>;
  skipTransition: () => void;
};
type ScreenDocument = Document & {
  startViewTransition?: (update: () => void) => ViewTransitionLike;
};

/** 斜扫：换歌；搬家：首页、播放页、全屏歌词之间。样式在 screenChange.css，按 html 上的这个属性选用 */
export type ScreenChange = "wipe" | "travel";
const ATTRIBUTE = "data-screen-change";

let running: ViewTransitionLike | null = null;

/** 只有看得到大画面时才动：可视化、曲库、开着面板、开屏还在，都直接换 */
export function canAnimateScreen(): boolean {
  if (typeof document === "undefined" || document.hidden) return false;
  if (typeof (document as ScreenDocument).startViewTransition !== "function") return false;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
  const { currentView } = getUiShellSnapshot();
  return (
    window.location.pathname === "/" &&
    (currentView === "home" || currentView === "player") &&
    !isAnyPanelOpen() &&
    document.querySelector('[data-testid="canto-splash-screen"]') === null
  );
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

/**
 * 拍下旧画面，执行 update，再动到新画面。上一次没动完就直接收尾，不排队。
 * onUpdated 在新页面已经排好、动画还没开始时调用，用来量新位置。
 */
export function changeScreen(kind: ScreenChange, update: () => void, onUpdated?: () => void): void {
  finishScreenChange();
  const root = document.documentElement;
  root.setAttribute(ATTRIBUTE, kind);
  document.addEventListener("click", handleClickDuring, true);
  const transition = (document as ScreenDocument).startViewTransition!(() => {
    flushSync(update);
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
      document.removeEventListener("click", handleClickDuring, true);
    });
}
