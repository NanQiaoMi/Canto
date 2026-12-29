import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { usePanelStore } from "@/store/panelStore";
import { useSourceConfigStore } from "@/store/sourceConfigStore";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  localStorage.clear();
  useSourceConfigStore.setState({
    isManagementModalOpen: true,
    activeManagementTab: "matrix",
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

async function renderModal() {
  const { SourceManagementModal } = await import("./SourceManagementModal");
  await act(async () => root.render(<SourceManagementModal />));
  return container.innerHTML;
}

describe("SourceManagementModal 三态接线", () => {
  it("同步失败时当前 Tab 显示错误态与重试入口", async () => {
    vi.spyOn(useSourceConfigStore.getState(), "syncBuiltinDesktopSources").mockRejectedValue(
      new Error("上游配置拉取失败")
    );
    const html = await renderModal();
    expect(html).toContain("上游配置拉取失败");
    expect(html).toContain("重试");
  });

  it("默认（同步成功）不显示错误态", async () => {
    vi.spyOn(useSourceConfigStore.getState(), "syncBuiltinDesktopSources").mockResolvedValue(
      undefined
    );
    const html = await renderModal();
    expect(html).not.toContain("重试");
  });
});

describe("SourceManagementModal 纸页", () => {
  it("是一张有名字、能关掉的纸，四个页签都在，听过的歌有门过去", async () => {
    vi.spyOn(useSourceConfigStore.getState(), "syncBuiltinDesktopSources").mockResolvedValue(
      undefined
    );
    await renderModal();

    const sheet = container.querySelector('[role="dialog"][aria-label="音源管理"]');
    expect(sheet?.classList.contains("paper")).toBe(true);
    const tabs = [...container.querySelectorAll('[role="group"][aria-label="音源管理"] button')];
    expect(tabs.map((tab) => tab.textContent)).toEqual(["音源", "洛雪脚本", "测速", "方案和备份"]);

    expect(container.textContent).toContain("听过自动存下的歌");

    const close = [...container.querySelectorAll("button")].find(
      (button) => button.textContent === "关闭"
    );
    await act(async () => close?.click());
    expect(useSourceConfigStore.getState().isManagementModalOpen).toBe(false);
  });

  it("没登录的平台点「去登录」会打开账号面板", async () => {
    vi.spyOn(useSourceConfigStore.getState(), "syncBuiltinDesktopSources").mockResolvedValue(
      undefined
    );
    usePanelStore.setState(usePanelStore.getInitialState(), true);
    await renderModal();
    await act(async () =>
      container.querySelector<HTMLElement>('[role="switch"][aria-label="QQ 音乐 开关"]')?.click()
    );
    expect(usePanelStore.getState().panels.accountCenter).toBe(true);
    expect(useSourceConfigStore.getState().isManagementModalOpen).toBe(false);
  });
});
