import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { packDownload, visualPack } from "@/lib/visualization/visualPack";
import { setStageSource } from "@/lib/visualization/stageLoader";
import { usePanelStore } from "@/store/panelStore";
import { useToastStore } from "@/store/toastStore";
import { useUiShellStore } from "@/store/uiShellStore";
import { useVisualizationStore } from "@/store/visualizationStore";
import ExtensionsPanel from "./ExtensionsPanel";

describe("拓展", () => {
  let host: HTMLDivElement;
  let root: Root;
  const button = (name: string) =>
    [...host.querySelectorAll("button")].find((el) => el.textContent === name);
  const click = (el: HTMLElement | null | undefined) => act(async () => el!.click());
  const lastToast = () => useToastStore.getState().toasts.at(-1);

  beforeEach(async () => {
    localStorage.clear();
    visualPack.set(false);
    packDownload.set({ status: "idle", images: new Set(), hasCode: false });
    setStageSource(async () => () => null);
    useToastStore.setState({ toasts: [] });
    useUiShellStore.setState({ currentView: "player", fullscreenSurface: "none" });
    usePanelStore.getState().openPanel("extensions");
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root.render(<ExtensionsPanel isOpen onClose={() => undefined} />));
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    setStageSource(null);
    vi.unstubAllGlobals();
  });

  it("添加时写出真实进度，加好了问要不要打开", async () => {
    const answers: Array<() => void> = [];
    vi.stubGlobal(
      "fetch",
      () => new Promise((resolve) => answers.push(() => resolve(new Response("x"))))
    );
    expect(host.textContent).toContain("没添加");
    expect(host.textContent).not.toContain("可视化的画质");
    expect(button("移除")).toBeUndefined();
    await click(button("添加"));
    expect(host.textContent).toContain("15 份里好了 1 份");
    expect(button("正在添加")?.disabled).toBe(true);
    await act(async () => answers.splice(0, 4).forEach((answer) => answer()));
    expect(host.textContent).toContain("15 份里好了 5 份");
    expect(host.querySelectorAll("img[data-inked]")).toHaveLength(4);
    expect(visualPack.get()).toBe(false);

    await act(async () => answers.forEach((answer) => answer()));
    expect(host.textContent).toContain("已添加");
    expect(host.textContent).toContain("可视化的画质");
    expect(localStorage.getItem("canto_visual_pack")).toBe("1");
    await click(button("打开看看"));
    expect(useUiShellStore.getState().currentView).toBe("visualization");
    expect(usePanelStore.getState().panels.extensions).toBe(false);
  });

  it("断网说明好了多少，能接着下；关了面板用提示告诉", async () => {
    vi.stubGlobal("fetch", async () => Promise.reject(new Error("offline")));
    await click(button("添加"));
    expect(host.textContent).toContain("没下载完，15 份里好了 1 份");
    expect(visualPack.get()).toBe(false);

    usePanelStore.getState().closePanel("extensions");
    vi.stubGlobal("fetch", async () => new Response("x"));
    await click(button("接着下"));
    expect(visualPack.get()).toBe(true);
    expect(lastToast()?.message).toBe("可视化加好了");
    expect(lastToast()?.action?.label).toBe("打开看看");
  });

  it("移除能撤销，选过的画面不动；点小样直接看那一种", async () => {
    await act(async () => visualPack.set(true));
    await click(host.querySelector<HTMLElement>('[aria-label="去看唱片纹"]'));
    expect(useVisualizationStore.getState().currentEffect).toBe("vinylGroove");

    await click(button("移除"));
    expect(visualPack.get()).toBe(false);
    expect(useUiShellStore.getState().currentView).toBe("player");
    expect(host.querySelector('[aria-label="去看唱片纹"]')).toBeNull();
    expect(useVisualizationStore.getState().currentEffect).toBe("vinylGroove");
    await act(async () => lastToast()?.action?.run());
    expect(visualPack.get()).toBe(true);
    expect(localStorage.getItem("canto_visual_pack")).toBe("1");
  });
});
