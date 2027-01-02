// S6-6b panelStore: 面板开合语义（open/close/toggle/closeAll）、PANEL_NAMES 注册表与
// 全屏面板互斥。跨 store 的兼容转发与持久化格式在 uiStore.facade.test.ts。
import { beforeEach, describe, expect, it } from "vitest";
import { LEGACY_PANEL_ALIASES, resolvePanelName } from "@/lib/panels/panelAliases";
import { markPanelBusy } from "@/lib/panels/panelExclusivity";
import { createDefaultPanels, FULLSCREEN_PANELS, PANEL_NAMES, usePanelStore } from "./panelStore";
import { useToastStore } from "./toastStore";

const initialPanelState = usePanelStore.getInitialState();

describe("panelStore (S6-6b)", () => {
  beforeEach(() => {
    usePanelStore.setState(initialPanelState, true);
    localStorage.clear();
  });

  it("opens and closes a panel", () => {
    usePanelStore.getState().openPanel("queue");
    expect(usePanelStore.getState().panels.queue).toBe(true);
    expect(usePanelStore.getState().isPanelOpen("queue")).toBe(true);

    usePanelStore.getState().closePanel("queue");
    expect(usePanelStore.getState().panels.queue).toBe(false);
    expect(usePanelStore.getState().isPanelOpen("queue")).toBe(false);
  });

  it("toggles a panel on and off", () => {
    usePanelStore.getState().togglePanel("search");
    expect(usePanelStore.getState().panels.search).toBe(true);

    usePanelStore.getState().togglePanel("search");
    expect(usePanelStore.getState().panels.search).toBe(false);
  });

  it("closes all panels", () => {
    const store = usePanelStore.getState();
    store.openPanel("queue");
    store.openPanel("search");
    store.openPanel("eq");

    usePanelStore.getState().closeAllPanels();

    expect(Object.values(usePanelStore.getState().panels).every((isOpen) => !isOpen)).toBe(true);
  });

  const openNames = () => PANEL_NAMES.filter((name) => usePanelStore.getState().panels[name]);

  it("keeps a single panel open, whichever pair is opened", () => {
    const store = usePanelStore.getState();
    store.openPanel("backupRestore");
    store.openPanel("eq");
    expect(openNames()).toEqual(["eq"]);

    store.openPanel("share");
    expect(openNames()).toEqual(["share"]);
  });

  it("lets search float over a panel but closes it when another panel opens", () => {
    const store = usePanelStore.getState();
    store.openPanel("queue");
    store.openPanel("search");
    expect(openNames()).toEqual(["queue", "search"]);

    store.openPanel("eq");
    expect(openNames()).toEqual(["eq"]);
  });

  it("does not replace a panel whose task is still running", () => {
    const store = usePanelStore.getState();
    store.openPanel("formatConverter");
    const release = markPanelBusy("formatConverter");

    store.openPanel("eq");
    expect(openNames()).toEqual(["formatConverter"]);
    expect(useToastStore.getState().toasts.at(-1)?.type).toBe("warning");

    store.openPanel("search");
    expect(openNames()).toEqual(["search", "formatConverter"]);
    store.closePanel("search");

    release();
    store.openPanel("eq");
    expect(openNames()).toEqual(["eq"]);
  });

  it("keeps opening an already-open fullscreen panel idempotent", () => {
    usePanelStore.getState().openPanel("share");
    usePanelStore.getState().openPanel("share");

    expect(usePanelStore.getState().panels.share).toBe(true);
    expect(usePanelStore.getState().panels.emotionMatrix).toBe(false);
  });

  it("registers every panel exactly once with a closed default", () => {
    const defaults = createDefaultPanels();

    expect(PANEL_NAMES).toHaveLength(34);
    expect(new Set(PANEL_NAMES).size).toBe(PANEL_NAMES.length);
    expect(Object.keys(defaults).sort()).toEqual([...PANEL_NAMES].sort());
    expect(Object.values(defaults).every((isOpen) => !isOpen)).toBe(true);
    expect(FULLSCREEN_PANELS.every((name) => PANEL_NAMES.includes(name))).toBe(true);
    expect(usePanelStore.getState().panels).toEqual(defaults);
  });

  it("maps panel names retired by the PR-4 and PR-12 merges onto the merged panels", () => {
    expect(resolvePanelName("history")).toBe("listeningHistory");
    expect(resolvePanelName("instantMix")).toBe("smartMixSession");
    expect(resolvePanelName("smartRandom")).toBe("smartMixSession");
    expect(resolvePanelName("libraryManager")).toBe("dataManager");
    expect(resolvePanelName("cloudMusic")).toBe("dataManager");
    expect(resolvePanelName("lyricsCoverEditor")).toBe("dataManager");
    expect(resolvePanelName("queue")).toBe("queue");
    for (const [legacy, target] of Object.entries(LEGACY_PANEL_ALIASES)) {
      expect(PANEL_NAMES).not.toContain(legacy);
      expect(PANEL_NAMES).toContain(target);
    }

    const store = usePanelStore.getState();
    store.openPanel("history");
    expect(usePanelStore.getState().panels.listeningHistory).toBe(true);
    expect(store.isPanelOpen("history")).toBe(true);
    expect(Object.keys(usePanelStore.getState().panels)).not.toContain("history");
    store.closePanel("history");
    expect(usePanelStore.getState().panels.listeningHistory).toBe(false);

    store.togglePanel("instantMix");
    expect(usePanelStore.getState().panels.smartMixSession).toBe(true);
    store.togglePanel("smartRandom");
    expect(usePanelStore.getState().panels.smartMixSession).toBe(false);

    store.openPanel("libraryManager");
    expect(usePanelStore.getState().panels.dataManager).toBe(true);
    store.closePanel("libraryManager");
    expect(usePanelStore.getState().panels.dataManager).toBe(false);

    store.openPanel("cloudMusic");
    expect(usePanelStore.getState().panels.dataManager).toBe(true);
    store.closePanel("cloudMusic");
    expect(usePanelStore.getState().panels.dataManager).toBe(false);
  });

  it("收掉的「播放器配色」转到设置", () => {
    usePanelStore.getState().openPanel("playerSkins");
    expect(openNames()).toEqual(["settings"]);
  });

  it("keeps the shelf3D aliases equivalent to the panel actions", () => {
    const store = usePanelStore.getState();

    store.openPanel("emotionMatrix");
    store.openShelf3D();
    expect(usePanelStore.getState().panels.shelf3D).toBe(true);
    // shelf3D 也是全屏面板：别名走的是同一条互斥语义。
    expect(usePanelStore.getState().panels.emotionMatrix).toBe(false);

    store.toggleShelf3D();
    expect(usePanelStore.getState().panels.shelf3D).toBe(false);

    store.setIsShelf3DOpen(true);
    expect(usePanelStore.getState().panels.shelf3D).toBe(true);

    usePanelStore.getState().closeShelf3D();
    expect(usePanelStore.getState().panels.shelf3D).toBe(false);
  });
});
