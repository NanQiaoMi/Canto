import { useEffect } from "react";
import { wantedTab } from "@/store/actions/settingActions";
import type { PanelName } from "@/store/panelStore";

/** 分页的面板用：从设置搜索过来时，直接翻到要找的那一页 */
export function useWantedTab<T extends string>(panel: PanelName, onTab: (tab: T) => void): void {
  const wanted = wantedTab.use();
  useEffect(() => {
    if (wanted?.panel !== panel) return;
    onTab(wanted.tab as T);
    wantedTab.set(null);
  }, [wanted, panel, onTab]);
}
