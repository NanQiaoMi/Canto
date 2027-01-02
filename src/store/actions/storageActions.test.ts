import { beforeEach, describe, expect, it } from "vitest";
import { markPanelBusy } from "@/lib/panels/panelExclusivity";
import { usePanelStore } from "@/store/panelStore";
import { useSourceConfigStore } from "@/store/sourceConfigStore";
import { useDataManagerStore } from "@/store/useDataManagerStore";
import { openStorage, wantedPlace } from "./storageActions";

beforeEach(() => {
  wantedPlace.set(null);
  usePanelStore.getState().closeAllPanels();
  useDataManagerStore.setState({ activeHubTab: "songs" });
});

describe("去「存储」", () => {
  it.each([
    ["offline", "downloads"],
    ["autosaved", "downloads"],
    ["tidy", "health_storage"],
    ["gaps", "health_storage"],
    ["import", "local"],
    ["songs", "songs"],
  ] as const)("%s 落到对的分页，挡在前面的面板都收起来", (place, tab) => {
    usePanelStore.getState().openPanel("professionalTools");
    useSourceConfigStore.getState().openManagementModal("matrix");
    openStorage(place);
    expect(useDataManagerStore.getState().activeHubTab).toBe(tab);
    expect(wantedPlace.get()).toBe(place);
    expect(usePanelStore.getState().panels.professionalTools).toBe(false);
    expect(useSourceConfigStore.getState().isManagementModalOpen).toBe(false);
  });

  it("正在转换时不关掉它，也不走开", () => {
    usePanelStore.getState().openPanel("formatConverter");
    const release = markPanelBusy("formatConverter");
    openStorage("offline");
    expect(usePanelStore.getState().panels.formatConverter).toBe(true);
    expect(wantedPlace.get()).toBeNull();
    release();
  });

  it("旧的面板名落到合并后的面板", () => {
    usePanelStore.getState().openPanel("statsAchievements");
    expect(usePanelStore.getState().panels.dnaJournal).toBe(true);
    usePanelStore.getState().openPanel("offlineCache");
    expect(usePanelStore.getState().panels.dataManager).toBe(true);
  });
});
