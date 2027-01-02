import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePanelStore } from "@/store/panelStore";
import { useUiShellStore } from "@/store/uiShellStore";
import { useRouteArrival, useRouteTravel, type AppPath } from "./useRouteTravel";

const router = vi.hoisted(() => ({ push: vi.fn(), prefetch: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

function Library() {
  useRouteArrival("/data-manager");
  return <p>library</p>;
}

function Home() {
  const go = useRouteTravel();
  return <button type="button" name="/data-manager" onClick={() => go("/data-manager")} />;
}

describe("useRouteTravel", () => {
  let host: HTMLDivElement;
  let root: Root;
  const settled = vi.fn();
  const start = vi.fn((update: () => void | Promise<void>) => {
    const done = Promise.resolve(update());
    void done.then(() => settled());
    return { ready: done, finished: done, skipTransition: vi.fn() };
  });
  const travel = (path: AppPath) =>
    host.querySelector<HTMLButtonElement>(`[name="${path}"]`)!.click();

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    Object.assign(document, { startViewTransition: start });
    usePanelStore.getState().closeAllPanels();
    useUiShellStore.setState({ currentView: "home" });
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root.render(<Home />));
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.useRealTimers();
    Reflect.deleteProperty(document, "startViewTransition");
    vi.unstubAllGlobals();
  });

  it("画面等到新页面排好才开始动，等的时候重复点不会再跳一次", async () => {
    await act(async () => travel("/data-manager"));
    travel("/data-manager");
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(document.documentElement.getAttribute("data-travel-to")).toBe("library");
    expect(settled).not.toHaveBeenCalled();
    await act(async () => root.render(<Library />));
    expect(settled).toHaveBeenCalledTimes(1);
    expect(router.prefetch).toHaveBeenCalledWith("/");
  });

  it("新页面迟迟不来就放开画面", async () => {
    vi.useFakeTimers();
    await act(async () => travel("/data-manager"));
    await act(async () => vi.advanceTimersByTimeAsync(800));
    expect(settled).toHaveBeenCalledTimes(1);
  });

  it("开着面板时直接跳转", async () => {
    usePanelStore.getState().openPanel("eq");
    travel("/data-manager");
    expect(router.push).toHaveBeenCalledWith("/data-manager");
    expect(start).not.toHaveBeenCalled();
  });
});
