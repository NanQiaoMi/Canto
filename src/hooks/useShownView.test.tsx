import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setStageSource } from "@/lib/visualization/stageLoader";
import { visualPack } from "@/lib/visualization/visualPack";
import { usePanelStore } from "@/store/panelStore";
import { useToastStore } from "@/store/toastStore";
import { useUiShellStore } from "@/store/uiShellStore";
import { useShownView, useViewTravel } from "./useShownView";

function Probe() {
  useViewTravel();
  const { view, lyrics, isArriving } = useShownView();
  return <p data-arriving={isArriving}>{lyrics ? "lyrics" : view}</p>;
}

describe("useShownView", () => {
  let host: HTMLDivElement;
  let root: Root;
  /** 浏览器拍好旧画面之后才执行的更新 */
  let updates: Array<() => void>;
  const skip = vi.fn();
  const start = vi.fn((update: () => void) => {
    updates.push(update);
    return { ready: Promise.resolve(), finished: new Promise(() => {}), skipTransition: skip };
  });
  const flush = () => act(async () => updates.splice(0).forEach((update) => update()));
  const shell = () => useUiShellStore.getState();

  beforeEach(async () => {
    updates = [];
    start.mockClear();
    skip.mockClear();
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    visualPack.set(true);
    Object.assign(document, { startViewTransition: start });
    usePanelStore.getState().closeAllPanels();
    useUiShellStore.setState({ currentView: "home", fullscreenSurface: "none" });
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root.render(<Probe />));
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    Reflect.deleteProperty(document, "startViewTransition");
    vi.unstubAllGlobals();
  });

  it("状态立刻切换，画面等旧样子拍好再换", async () => {
    await act(async () => shell().setCurrentView("player"));
    expect(shell().currentView).toBe("player");
    expect(host.textContent).toBe("home");
    await flush();
    expect(host.textContent).toBe("player");
    await act(async () => shell().setFullscreenLyrics(true));
    await flush();
    expect(host.textContent).toBe("lyrics");
    expect(start).toHaveBeenCalledTimes(2);
  });

  it("还没换完又点了别的，停在最后点的那页", async () => {
    await act(async () => shell().setCurrentView("player"));
    await act(async () => shell().setFullscreenLyrics(true));
    await act(async () => shell().setCurrentView("home"));
    await flush();
    expect(host.textContent).toBe("home");
  });

  it("动画途中点到别的按钮，收尾后补上这一下", async () => {
    let finish: () => void = () => undefined;
    start.mockImplementationOnce((update) => {
      update();
      const finished = new Promise<void>((resolve) => (finish = resolve));
      return { ready: Promise.resolve(), finished, skipTransition: skip };
    });
    await act(async () => shell().setCurrentView("player"));
    const button = document.createElement("button");
    host.append(button);
    const clicked = vi.fn();
    button.addEventListener("click", clicked);
    document.elementFromPoint = () => button;
    document.documentElement.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(skip).toHaveBeenCalled();
    expect(clicked).not.toHaveBeenCalled();
    await act(async () => finish());
    expect(clicked).toHaveBeenCalledTimes(1);
    Reflect.deleteProperty(document, "elementFromPoint");
  });

  it("进出可视化收成圆，圆心在唱片上", async () => {
    const disc = document.createElement("div");
    disc.dataset.fly = "disc";
    disc.getBoundingClientRect = () => ({ left: 100, top: 50, width: 200, height: 200 }) as DOMRect;
    host.append(disc);
    await act(async () => shell().setCurrentView("visualization"));
    expect(document.documentElement.getAttribute("data-screen-change")).toBe("iris");
    expect(document.documentElement.style.getPropertyValue("--iris-x")).toBe("200.0px");
    expect(document.documentElement.style.getPropertyValue("--iris-y")).toBe("150.0px");
    expect(host.textContent).toBe("home");
    await flush();
    expect(host.textContent).toBe("visualization");
    await act(async () => shell().setCurrentView("player"));
    await flush();
    expect(host.textContent).toBe("player");
    expect(start).toHaveBeenCalledTimes(2);
  });

  it("纸面收完之前，可视化先不画", async () => {
    let finish: () => void = () => undefined;
    start.mockImplementationOnce((update) => {
      update();
      const finished = new Promise<void>((resolve) => (finish = resolve));
      return { ready: Promise.resolve(), finished, skipTransition: skip };
    });
    await act(async () => shell().setCurrentView("visualization"));
    const probe = host.querySelector("p")!;
    expect(probe.textContent).toBe("visualization");
    expect(probe.dataset.arriving).toBe("true");
    await act(async () => finish());
    expect(probe.dataset.arriving).toBe("false");
  });

  it("可视化还没下载时画面停在原处，下载好再进；下载不成回到原来那页并说明", async () => {
    let done: (stage: () => null) => void = () => undefined;
    let fail: () => void = () => undefined;
    const source = vi.fn(
      () =>
        new Promise<() => null>((resolve, reject) => {
          done = resolve;
          fail = () => reject(new Error("offline"));
        })
    );
    setStageSource(source);
    try {
      await act(async () => shell().setCurrentView("visualization"));
      await act(async () => shell().setIsNavMenuOpen(true));
      expect(host.textContent).toBe("home");
      expect(start).not.toHaveBeenCalled();
      await act(async () => fail());
      expect(shell().currentView).toBe("home");
      expect(useToastStore.getState().toasts.at(-1)?.message).toContain("没下载下来");

      await act(async () => shell().setCurrentView("visualization"));
      expect(source).toHaveBeenCalledTimes(2);
      await act(async () => done(() => null));
      await flush();
      expect(host.textContent).toBe("visualization");

      await act(async () => shell().setCurrentView("home"));
      await flush();
      await act(async () => shell().setCurrentView("visualization"));
      await flush();
      expect(source).toHaveBeenCalledTimes(2);
    } finally {
      setStageSource(null);
    }
  });

  it("上次停在可视化、但没有这个包：回播放页，不去下载", async () => {
    const source = vi.fn(() => new Promise<() => null>(() => undefined));
    setStageSource(source);
    visualPack.set(false);
    try {
      await act(async () => useUiShellStore.setState({ currentView: "visualization" }));
      await flush();
      expect(shell().currentView).toBe("player");
      expect(host.textContent).toBe("player");
      expect(source).not.toHaveBeenCalled();
    } finally {
      setStageSource(null);
    }
  });

  it("挂上之前就已经恢复到可视化、但没有这个包：也回播放页", async () => {
    const source = vi.fn(() => new Promise<() => null>(() => undefined));
    setStageSource(source);
    visualPack.set(false);
    try {
      await act(async () => root.unmount());
      useUiShellStore.setState({ currentView: "visualization" });
      root = createRoot(host);
      await act(async () => root.render(<Probe />));
      expect(host.textContent).toBe("player");
      expect(source).not.toHaveBeenCalled();
    } finally {
      setStageSource(null);
    }
  });

  it("开着面板、减少动态效果时直接换", async () => {
    usePanelStore.getState().openPanel("eq");
    await act(async () => shell().setCurrentView("player"));
    expect(host.textContent).toBe("player");
    usePanelStore.getState().closeAllPanels();
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    await act(async () => shell().setCurrentView("home"));
    expect(host.textContent).toBe("home");
    await act(async () => shell().setCurrentView("visualization"));
    expect(host.textContent).toBe("visualization");
    expect(start).not.toHaveBeenCalled();
  });
});
