/**
 * 面板互斥规则：同一时间只开一个面板，搜索条例外（可以浮在其它面板上）。
 *
 * 正在跑任务的面板（转换、检测、恢复等）不会被自动关闭——关闭会卸载组件并中断任务，
 * 因此打开其它面板的请求会被拦下并提示。用户主动点关闭按钮不受影响。
 */
import type { PanelName } from "@/store/panelStore";

type Panels = Record<PanelName, boolean>;

/** 允许浮在其它面板之上的面板。 */
const OVERLAY_PANEL: PanelName = "search";

const busyPanels = new Map<string, number>();

/** 登记一个正在跑的任务；返回的函数用于注销。 */
export function markPanelBusy(name: string): () => void {
  busyPanels.set(name, (busyPanels.get(name) ?? 0) + 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const left = (busyPanels.get(name) ?? 1) - 1;
    if (left > 0) busyPanels.set(name, left);
    else busyPanels.delete(name);
  };
}

export function isPanelBusy(name: string): boolean {
  return busyPanels.has(name);
}

/** 打开 name 之后的面板状态；被运行中的任务拦下时返回 null。 */
export function openExclusivePanel(panels: Panels, name: PanelName): Panels | null {
  if (name === OVERLAY_PANEL) return { ...panels, [name]: true };

  const names = Object.keys(panels) as PanelName[];
  if (names.some((other) => other !== name && panels[other] && isPanelBusy(other))) {
    return null;
  }
  const next = { ...panels };
  for (const other of names) next[other] = other === name;
  return next;
}

/** 当前最上层的面板：搜索条在最上，其次是唯一打开的那个面板。 */
export function getTopPanel(panels: Panels): PanelName | null {
  if (panels[OVERLAY_PANEL]) return OVERLAY_PANEL;
  return (Object.keys(panels) as PanelName[]).find((name) => panels[name]) ?? null;
}

export function hasOpenPanel(panels: Panels): boolean {
  return getTopPanel(panels) !== null;
}
