import {
  downloadVisualPack,
  dropVisualPack,
  saveVisualPack,
  visualPack,
} from "@/lib/visualization/visualPack";
import { setVisualizationEffect } from "@/store/actions/serviceActions";
import { showUndo } from "@/store/actions/undoActions";
import { usePanelStore } from "@/store/panelStore";
import { useToastStore } from "@/store/toastStore";
import { useUiShellStore } from "@/store/uiShellStore";
import type { VisualizationEffect } from "@/lib/visualization/effects";

const DONE_MS = 6000;

const warnUnsaved = () =>
  useToastStore.getState().showToast("这次有效，但没记下来，浏览器给的空间满了", "error", DONE_MS);

/** 关掉面板去可视化页；给了 effect 就直接换到那种画面 */
export function openVisuals(effect?: VisualizationEffect): void {
  if (effect) setVisualizationEffect(effect);
  usePanelStore.getState().closePanel("extensions");
  useUiShellStore.getState().setCurrentView("visualization");
}

/** 下载好才算添加。面板已经关了，就用提示告诉一声 */
export async function addVisualPack(): Promise<void> {
  if (visualPack.get()) return;
  const isDone = await downloadVisualPack();
  if (isDone && !saveVisualPack(true)) warnUnsaved();
  if (usePanelStore.getState().panels.extensions) return;
  const { showToast } = useToastStore.getState();
  if (isDone) {
    showToast("可视化加好了", "success", DONE_MS, {
      action: { label: "打开看看", run: () => openVisuals() },
    });
  } else {
    showToast("可视化没下载完，请检查网络后再试", "error", DONE_MS, {
      action: { label: "去看看", run: () => usePanelStore.getState().openPanel("extensions") },
    });
  }
}

export function removeVisualPack(): void {
  const shell = useUiShellStore.getState();
  if (shell.currentView === "visualization") shell.setCurrentView("player");
  const isSaved = dropVisualPack();
  showUndo("移除了可视化，选过的画面和参数都留着", () => {
    if (!saveVisualPack(true)) warnUnsaved();
  });
  if (!isSaved) warnUnsaved();
}
