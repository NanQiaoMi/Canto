import { flushSync } from "react-dom";
import { getUiShellSnapshot, isAnyPanelOpen } from "@/store/actions/shellActions";

type ViewTransitionLike = {
  ready: Promise<unknown>;
  finished: Promise<unknown>;
  skipTransition: () => void;
};
type WipeDocument = Document & {
  startViewTransition?: (update: () => void) => ViewTransitionLike;
};

let running: ViewTransitionLike | null = null;

/** 只有看得到大画面时才扫：可视化、曲库、开着面板、开屏还在，都直接换 */
export function canWipe(): boolean {
  if (typeof document === "undefined" || document.hidden) return false;
  if (typeof (document as WipeDocument).startViewTransition !== "function") return false;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
  const { currentView } = getUiShellSnapshot();
  return (
    window.location.pathname === "/" &&
    (currentView === "home" || currentView === "player") &&
    !isAnyPanelOpen() &&
    document.querySelector('[data-testid="canto-splash-screen"]') === null
  );
}

/** 换歌：新的一张从左下斜着盖过来，角度取开屏那条 -42°（动画写在 globals.css） */
export function wipeTo(update: () => void): void {
  // 连着切歌时，上一次没扫完就直接收尾，不排队
  running?.skipTransition();
  const transition = (document as WipeDocument).startViewTransition!(() => flushSync(update));
  running = transition;
  transition.ready.catch(() => undefined);
  transition.finished
    .catch(() => undefined)
    .finally(() => {
      if (running === transition) running = null;
    });
}
