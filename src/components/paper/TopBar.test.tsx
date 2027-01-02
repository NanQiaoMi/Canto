import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePanelStore } from "@/store/panelStore";
import { useSourceConfigStore } from "@/store/sourceConfigStore";
import { useThemeStore } from "@/store/themeStore";
import { useUiShellStore } from "@/store/uiShellStore";
import { TopBar } from "./TopBar";
import { DISCOVER_MENU, TOOLS_MENU } from "./topBarMenus";

const mocks = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));

describe("TopBar", () => {
  let host: HTMLDivElement;
  let root: Root;

  const render = (page: "home" | "library" = "home") =>
    act(async () => root.render(<TopBar page={page} />));
  const button = (label: string) =>
    [...host.querySelectorAll("button")].find(
      (el) => (el.querySelector("b") ?? el).textContent?.trim() === label
    );
  const click = (label: string) => act(async () => button(label)!.click());
  const sheet = () => host.querySelector('[data-testid="top-sheet"]');

  beforeEach(async () => {
    mocks.push.mockClear();
    usePanelStore.getState().closeAllPanels();
    useUiShellStore.setState({ currentView: "home" });
    useThemeStore.setState({ themeMode: "light" });
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
  });

  it.each([
    ["发现", DISCOVER_MENU],
    ["工具", TOOLS_MENU],
  ] as const)("opens the matching panel from every entry under %s", async (menu, entries) => {
    await render();
    for (const { label, target } of entries) {
      if (!("panel" in target)) continue;
      usePanelStore.getState().closeAllPanels();
      await click(menu);
      await click(label);
      expect(usePanelStore.getState().panels[target.panel], label).toBe(true);
      expect(sheet()).toBeNull();
    }
  });

  it("手指操作的设备上不列键盘快捷键；「工具」里音频工具只占一行", async () => {
    await render();
    await click("设置");
    expect(button("键盘快捷键")).toBeDefined();
    await click("设置");
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query === "(pointer: coarse)",
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    await click("设置");
    expect(button("键盘快捷键")).toBeUndefined();
    expect(button("偏好设置")).toBeDefined();
    await click("工具");
    expect(button("音频工具")).toBeDefined();
    expect(button("格式转换")).toBeUndefined();
    vi.unstubAllGlobals();
  });

  it("opens source management from 发现", async () => {
    await render("library");
    await click("发现");
    await click("音源管理");
    expect(useSourceConfigStore.getState().isManagementModalOpen).toBe(true);
    expect(useSourceConfigStore.getState().activeManagementTab).toBe("matrix");
  });

  it("switches between day and night from 设置", async () => {
    await render();
    await click("设置");
    await click("切到夜间");
    expect(useThemeStore.getState().themeMode).toBe("dark");
    await click("设置");
    await click("切到白天");
    expect(useThemeStore.getState().themeMode).toBe("light");
  });

  it("closes only the menu on Escape, and closes on an outside press", async () => {
    const outer = vi.fn();
    window.addEventListener("keydown", outer);
    await render();
    await click("工具");
    await act(async () => {
      document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(sheet()).toBeNull();
    expect(outer).not.toHaveBeenCalled();
    window.removeEventListener("keydown", outer);

    await click("工具");
    await act(async () => {
      document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    expect(sheet()).toBeNull();
  });

  it("marks the current page and goes between home and library", async () => {
    await render();
    expect(button("首页")?.getAttribute("aria-current")).toBe("page");
    await click("曲库");
    expect(mocks.push).toHaveBeenLastCalledWith("/data-manager");
    await render("library");
    expect(button("曲库")?.getAttribute("aria-current")).toBe("page");
    await click("首页");
    expect(mocks.push).toHaveBeenLastCalledWith("/");
  });
});
