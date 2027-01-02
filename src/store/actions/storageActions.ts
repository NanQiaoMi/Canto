/** 从别处去曲库的某一页：存储、导入、歌曲。入口散在各处，都从这里走，落到同一个地方 */
import { isPanelBusy } from "@/lib/panels/panelExclusivity";
import { createSignal } from "@/lib/state/signal";
import { notifyPanelBusy, PANEL_NAMES, usePanelStore } from "@/store/panelStore";
import { useSourceConfigStore } from "@/store/sourceConfigStore";
import { useDataManagerStore, type HubTabKey } from "@/store/useDataManagerStore";

/** offline 离线页开头，autosaved 听过自动存下的，tidy 整理页开头，gaps 缺东西的歌，
 * import 导入音乐，songs 全部歌曲 */
export type StoragePlace = "offline" | "autosaved" | "tidy" | "gaps" | "import" | "songs";

const TABS: Record<StoragePlace, HubTabKey> = {
  offline: "downloads",
  autosaved: "downloads",
  tidy: "health_storage",
  gaps: "health_storage",
  import: "local",
  songs: "songs",
};

/** 想去哪一段。到了以后由那一段自己清掉 */
export const wantedPlace = createSignal<StoragePlace | null>(null);

export function openStorage(place: StoragePlace): void {
  const { panels, closeAllPanels } = usePanelStore.getState();
  // 正在转换、恢复的面板关掉就断了，先让它做完
  if (PANEL_NAMES.some((name) => panels[name] && isPanelBusy(name))) {
    notifyPanelBusy();
    return;
  }
  closeAllPanels();
  useSourceConfigStore.getState().closeManagementModal();
  useDataManagerStore.getState().setActiveHubTab(TABS[place]);
  wantedPlace.set(place);
}
