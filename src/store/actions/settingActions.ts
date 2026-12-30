import { createSignal } from "@/lib/state/signal";
import { openAccount } from "@/store/actions/accountActions";
import { openStorage, type StoragePlace } from "@/store/actions/storageActions";
import { usePanelStore, type PanelName } from "@/store/panelStore";
import { useSourceConfigStore } from "@/store/sourceConfigStore";

export type SettingTarget =
  | { panel: PanelName; tab?: string }
  | { sources: "matrix" | "lx_scripts" | "backup" }
  | { storage: StoragePlace };

/** 从搜索过来，想直接到某个面板的哪一页。那个面板自己取走 */
export const wantedTab = createSignal<{ panel: PanelName; tab: string } | null>(null);

export function openTarget(target: SettingTarget): void {
  if ("storage" in target) openStorage(target.storage);
  else if ("sources" in target) useSourceConfigStore.getState().openManagementModal(target.sources);
  else if (target.panel === "accountCenter") openAccount();
  else {
    wantedTab.set(target.tab ? { panel: target.panel, tab: target.tab } : null);
    usePanelStore.getState().openPanel(target.panel);
  }
}
