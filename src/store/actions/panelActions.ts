/**
 * Esc 关闭面板的命令式动作：keydown 处理器没有 React 上下文，「此刻」的面板状态在动作层读取。
 */
import { getTopPanel, isPanelBusy } from "@/lib/panels/panelExclusivity";
import { songMenu } from "@/lib/songMenu/songMenu";
import { useSourceConfigStore } from "@/store/sourceConfigStore";
import { notifyPanelBusy, usePanelStore, type PanelName } from "@/store/panelStore";

/** 自己处理 Esc 的面板：内部还有子层（抽屉、编辑态、详情）要先收起，交给它们自己。 */
const SELF_ESCAPE_PANELS: ReadonlySet<PanelName> = new Set<PanelName>([
  "queue",
  "settings",
  "visualSettings",
  "keyboardShortcuts",
  "dailyRecommendation",
  "aiAgent",
  "aiSettings",
  "shelf3D",
  "dataManager",
]);

/** 关闭最上层面板；返回 false 表示这次 Esc 不归这里管（没有面板，或面板自己处理）。 */
export function dismissTopPanel(): boolean {
  // 歌曲菜单盖在所有东西上面
  if (songMenu.get()) {
    songMenu.set(null);
    return true;
  }

  // 音源管理不在面板表里，而且总是盖在最上面
  const sources = useSourceConfigStore.getState();
  if (sources.isManagementModalOpen) {
    sources.closeManagementModal();
    return true;
  }

  const { panels, closePanel } = usePanelStore.getState();
  const top = getTopPanel(panels);
  if (!top || SELF_ESCAPE_PANELS.has(top)) return false;

  if (isPanelBusy(top)) notifyPanelBusy();
  else closePanel(top);
  return true;
}
