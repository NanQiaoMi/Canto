import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePanelStore } from "@/store/panelStore";
import { useUiShellStore } from "@/store/uiShellStore";
import { useShownView, useViewTravel } from "./useShownView";

function Probe() {
  useViewTravel();
  const { view, lyrics } = useShownView();
  return <p>{lyrics ? "lyrics" : view}</p>;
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

  it("去可视化、开着面板、减少动态效果时直接换", async () => {
    await act(async () => shell().setCurrentView("visualization"));
    expect(host.textContent).toBe("visualization");
    await act(async () => shell().setCurrentView("player"));
    expect(host.textContent).toBe("player");
    usePanelStore.getState().openPanel("eq");
    await act(async () => shell().setCurrentView("home"));
    expect(host.textContent).toBe("home");
    usePanelStore.getState().closeAllPanels();
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    await act(async () => shell().setCurrentView("player"));
    expect(host.textContent).toBe("player");
    expect(start).not.toHaveBeenCalled();
  });
});
