import { useEffect, useSyncExternalStore } from "react";
import {
  canAnimate,
  changeScreen,
  finishScreenChange,
  whenScreenSettled,
} from "@/lib/theme/screenChange";
import { markField, markIris } from "@/lib/theme/screenMarks";
import { isStageReady, loadStage } from "@/lib/visualization/stageLoader";
import { visualPack } from "@/lib/visualization/visualPack";
import { getUiShellSnapshot, isAnyPanelOpen } from "@/store/actions/shellActions";
import { showToast } from "@/store/actions/uiActions";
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
  /** 可视化专用：纸面还在收成圆，底下先保持全黑，收完再开始画 */
  isArriving?: boolean;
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

/** 纸面收完了，可视化可以开始画 */
function markArrived(): void {
  if (!shown?.isArriving) return;
  shown = { ...shown, isArriving: false };
  listeners.forEach((listener) => listener());
}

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

/** 等这么久还没下载好，就说一声正在下载 */
const STAGE_NOTE_MS = 600;
let isFetching = false;

/** 可视化还没下载：画面先停在原处，下载好再走；下载不成就回到原来那页 */
function fetchStage(onReady: () => void): void {
  if (isFetching) return;
  isFetching = true;
  const note = setTimeout(() => showToast("正在下载可视化的画面"), STAGE_NOTE_MS);
  loadStage()
    .finally(() => {
      isFetching = false;
      clearTimeout(note);
    })
    .then(onReady, () => {
      if (live().view !== "visualization") return;
      getUiShellSnapshot().setCurrentView(shown && isStage(shown) ? shown.view : "player");
      showToast("可视化的画面没下载下来，请检查网络后再点一次", "error");
    });
}

/** 停在可视化页，但这个包没添加或已经移除 */
const isStageMissing = () => live().view === "visualization" && !visualPack.get();
/** 回播放页，不留黑屏 */
function leaveMissingStage(): void {
  if (isStageMissing()) getUiShellSnapshot().setCurrentView("player");
}

/** 首页、播放页、全屏歌词之间搬家；进出可视化收成圆；其余直接换。只在主页面挂一次。 */
export function useViewTravel(): void {
  useEffect(() => {
    const follow = () => {
      const next = live();
      if (isStageMissing()) {
        // 等这一轮通知发完再改，不然排在后面的会记下旧的页面
        queueMicrotask(leaveMissingStage);
        return;
      }
      if (!shown || isSame(shown, next)) return;
      if (next.view === "visualization" && !isStageReady()) {
        fetchStage(follow);
        return;
      }
      const stages = Number(isStage(shown)) + Number(isStage(next));
      const views = [shown.view, next.view];
      if (stages === 0 || !canAnimate() || isAnyPanelOpen()) {
        finishScreenChange();
        setShown(next);
        return;
      }
      // 等到真正换的那一刻再读一次状态：中途可能又点了别的
      const update = () => setShown(live());
      if (stages === 2) {
        markField("from");
        changeScreen("travel", update, { onUpdated: () => markField("to") });
      } else if (views.includes("visualization")) {
        const isLeaving = isStage(next);
        if (!isLeaving) markIris();
        const enter = () => {
          const target = live();
          setShown({ ...target, isArriving: target.view === "visualization" });
        };
        changeScreen("iris", enter, {
          onUpdated: isLeaving ? () => void markIris() : undefined,
        });
        void whenScreenSettled().then(markArrived);
      } else {
        finishScreenChange();
        setShown(next);
      }
    };
    // 页面挂上之前，上次的页面可能已经恢复好了
    leaveMissingStage();
    setShown(live());
    // 一打开就停在可视化：没有旧画面可留，直接下载
    if (live().view === "visualization" && !isStageReady()) fetchStage(() => undefined);
    const unsubscribe = useUiShellStore.subscribe(follow);
    return () => {
      unsubscribe();
      setShown(null);
    };
  }, []);
}
