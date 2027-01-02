import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_EFFECT_SETTINGS } from "@/lib/visualization/effectDefaults";
import { useToastStore } from "@/store/toastStore";
import { useVisualizationStore } from "@/store/visualizationStore";
import { VisualizationSettingsPanel } from "./VisualizationSettingsPanel";

let root: Root;
let host: HTMLDivElement;
const button = (name: string) =>
  [...host.querySelectorAll("button")].find(
    (item) => (item.getAttribute("aria-label") ?? item.textContent) === name
  );
const click = (name: string) => act(async () => button(name)!.click());
const undo = () => act(async () => useToastStore.getState().toasts.at(-1)?.action?.run());
const store = () => useVisualizationStore.getState();

beforeEach(async () => {
  localStorage.clear();
  useToastStore.setState(useToastStore.getInitialState(), true);
  useVisualizationStore.setState(useVisualizationStore.getInitialState(), true);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () =>
    root.render(<VisualizationSettingsPanel isOpen onClose={() => undefined} />)
  );
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe("调画面", () => {
  it("只列这种画面存下来的样子", async () => {
    expect(host.textContent).not.toContain("深空黑洞");
    await act(async () => store().setCurrentEffect("cyberpunkParticles"));
    expect(host.textContent).toContain("深空黑洞");
  });

  it("删掉能撤销，放回原来的位置", async () => {
    await act(async () => store().setCurrentEffect("cyberpunkParticles"));
    const before = store().presets;
    await click("删掉「超新星遗迹」");
    expect(store().presets).toHaveLength(before.length - 1);
    await undo();
    expect(store().presets).toEqual(before);
  });

  it("选配色不用拖数字；动过以后就不算原来那份了", async () => {
    await act(async () => store().savePreset("我的"));
    expect(store().currentPresetId).not.toBeNull();
    await click("暮霞");
    expect(store().effectSettings.cinematicOrientalInk.colorScheme).toBe(2);
    expect(button("暮霞")?.getAttribute("aria-pressed")).toBe("true");
    expect(store().currentPresetId).toBeNull();
  });

  it("恢复原样，也能撤销", async () => {
    await click("水墨");
    await click("恢复原样");
    expect(store().effectSettings.cinematicOrientalInk).toEqual(
      DEFAULT_EFFECT_SETTINGS.cinematicOrientalInk
    );
    await undo();
    expect(store().effectSettings.cinematicOrientalInk.colorScheme).toBe(1);
  });

  it("存下来的样子下次打开还在；认不出的画面和少了的参数不会弄坏它", async () => {
    await act(async () => store().savePreset("我的"));
    const saved = JSON.parse(localStorage.getItem("visualization-store-v1")!);
    saved.state.currentEffect = "没有这种";
    saved.state.effectSettings = { spatialMesh: { speed: 2 } };
    useVisualizationStore.setState(useVisualizationStore.getInitialState(), true);
    localStorage.setItem("visualization-store-v1", JSON.stringify(saved));
    await act(async () => useVisualizationStore.persist.rehydrate());
    expect(store().presets.at(-1)?.name).toBe("我的");
    expect(store().currentEffect).toBe("cinematicOrientalInk");
    expect(store().effectSettings.spatialMesh).toEqual({
      ...DEFAULT_EFFECT_SETTINGS.spatialMesh,
      speed: 2,
    });
  });
});
