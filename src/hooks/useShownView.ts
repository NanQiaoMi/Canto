import { useEffect, useSyncExternalStore } from "react";
import { readFieldShape } from "@/lib/theme/fieldShape";
import { canAnimateScreen, changeScreen, finishScreenChange } from "@/lib/theme/screenChange";
import { getUiShellSnapshot } from "@/store/actions/shellActions";
import { useUiShellStore, type ViewType } from "@/store/uiShellStore";

/**
 * 画面上正在展示的页面。
 *
 * 状态切换是立刻的；画面要先拍下旧样子，再让唱片、歌名搬到新位置，所以晚一帧。
 * 页面骨架读这里，其余逻辑仍读 uiShellStore。唯一写入方是 useViewTravel。
 */
export interface ShownView {
  view: ViewType;
  lyrics: boolean;
}

let shown: ShownView | null = null;
const listeners = new Set<() => void>();

const live = (): ShownView => {
  const { currentView, fullscreenSurface } = getUiShellSnapshot();
  return { view: currentView, lyrics: fullscreenSurface === "lyrics" };
};
const isSame = (a: ShownView, b: ShownView) => a.view === b.view && a.lyrics === b.lyrics;

function setShown(next: ShownView | null): void {
  if (shown && next && isSame(shown, next)) return;
  shown = next;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** 没人负责搬家时（组件单独渲染），直接等于当前状态 */
export function useShownView(): ShownView {
  const view = useUiShellStore((state) => state.currentView);
  const lyrics = useUiShellStore((state) => state.fullscreenSurface === "lyrics");
  const managed = useSyncExternalStore(
    subscribe,
    () => shown,
    () => null
  );
  return managed ?? { view, lyrics };
}

const isStage = ({ view }: ShownView) => view === "home" || view === "player";

/** 色块是裁出来的形状，截图放大会变形，所以量出前后两个形状，由样式从一个推到另一个 */
function markField(end: "from" | "to"): void {
  const field = [...document.querySelectorAll<HTMLElement>('[data-fly="field"]')].at(-1);
  if (!field) return;
  const { clip, color } = readFieldShape(field);
  const { style } = document.documentElement;
  style.setProperty(`--field-${end}`, clip);
  style.setProperty(`--field-${end}-color`, color);
}

/** 首页、播放页、全屏歌词之间搬家；其余页面直接换。只在主页面挂一次。 */
export function useViewTravel(): void {
  useEffect(() => {
    setShown(live());
    const unsubscribe = useUiShellStore.subscribe(() => {
      const next = live();
      if (!shown || isSame(shown, next)) return;
      if (!isStage(shown) || !isStage(next) || !canAnimateScreen()) {
        finishScreenChange();
        setShown(next);
        return;
      }
      markField("from");
      // 等到真正换的那一刻再读一次：中途可能又点了别的
      changeScreen(
        "travel",
        () => setShown(live()),
        () => markField("to")
      );
    });
    return () => {
      unsubscribe();
      setShown(null);
    };
  }, []);
}
