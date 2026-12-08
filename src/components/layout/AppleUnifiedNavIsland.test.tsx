import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { AppleUnifiedNavIsland } from "./AppleUnifiedNavIsland";

import { usePanelStore } from "@/store/panelStore";
import { useSourceConfigStore } from "@/store/sourceConfigStore";

const mocks = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));

vi.mock("framer-motion", () => ({
  /* eslint-disable @typescript-eslint/no-explicit-any */
  motion: new Proxy(
    {},
    {
      get: (_, prop: string) => {
        return ({ children, _animate, _transition, ...props }: any) => {
          return React.createElement(prop, props, children);
        };
      },
    }
  ),
  AnimatePresence: ({ children }: any) => <>{children}</>,
}));

describe("AppleUnifiedNavIsland search avoidance", () => {
  it("renders with data-search-avoidance='idle' when search panel is closed", () => {
    const html = renderToStaticMarkup(<AppleUnifiedNavIsland isSearchOpen={false} />);
    expect(html).toContain("舞台");
    expect(html).toContain('data-search-avoidance="idle"');
  });

  it("renders with data-search-avoidance='shifted' when search panel is opened", () => {
    const html = renderToStaticMarkup(<AppleUnifiedNavIsland isSearchOpen={true} />);
    expect(html).toContain("舞台");
    expect(html).toContain('data-search-avoidance="shifted"');
  });

  it("renders with data-search-avoidance='toast-avoidance' when toast is active and search is closed", () => {
    const html = renderToStaticMarkup(
      <AppleUnifiedNavIsland isSearchOpen={false} hasActiveToast={true} />
    );
    expect(html).toContain("舞台");
    expect(html).toContain('data-search-avoidance="toast-avoidance"');
  });
});

describe("AppleUnifiedNavIsland library navigation", () => {
  let container: HTMLDivElement;
  let root: Root;

  const stubViewport = (matchesCompact: boolean) => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockImplementation((media: string) => ({
        matches: matchesCompact,
        media,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }))
    );
  };

  beforeEach(() => {
    mocks.push.mockClear();
    usePanelStore.getState().closeAllPanels();
    useSourceConfigStore.setState({
      isManagementModalOpen: false,
      activeManagementTab: "lx_scripts",
    });
    stubViewport(false);
  });

  afterEach(async () => {
    await act(async () => root?.unmount());
    container?.remove();
    vi.unstubAllGlobals();
  });

  it("opens the library manager with client navigation", async () => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    await act(async () => root.render(<AppleUnifiedNavIsland />));

    const libraryHub = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("发现")
    );
    expect(libraryHub).toBeDefined();

    await act(async () =>
      libraryHub?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))
    );

    const managerEntry = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("曲库")
    );
    expect(managerEntry).toBeDefined();
    const hrefBeforeClick = window.location.href;

    await act(async () =>
      managerEntry?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))
    );

    expect(mocks.push).toHaveBeenCalledWith("/data-manager");
    expect(window.location.href).toBe(hrefBeforeClick);
  });

  it("uses short <=4-char labels without marketing phrases across all hubs and opens added panels", async () => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    await act(async () => root.render(<AppleUnifiedNavIsland />));

    const hubLabels = ["舞台", "歌词", "发现", "工具"];
    const collectedLabels: string[] = [];

    for (const hubLabel of hubLabels) {
      const hubBtn = Array.from(container.querySelectorAll("button")).find(
        (button) => button.textContent?.trim() === hubLabel
      );
      expect(hubBtn).toBeDefined();
      expect(hubLabel.length).toBeLessThanOrEqual(4);

      await act(async () =>
        hubBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))
      );

      const menuButtons = Array.from(
        container.querySelectorAll("div.z-\\[9999\\] button")
      ) as HTMLButtonElement[];
      expect(menuButtons.length).toBeGreaterThan(0);

      for (const itemBtn of menuButtons) {
        const titleSpan = itemBtn.querySelector("span.text-\\[12\\.5px\\]");
        const itemLabel = titleSpan?.textContent?.trim() ?? "";
        expect(itemLabel.length).toBeGreaterThan(0);
        expect(itemLabel.length).toBeLessThanOrEqual(4);
        collectedLabels.push(itemLabel);
      }

      // Close hub before opening the next one
      await act(async () =>
        hubBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))
      );
    }

    expect(collectedLabels).toEqual([
      "音源",
      "唱片架",
      "可视化",
      "歌词设置",
      "歌词海报",
      "曲库",
      "云账号",
      "每日推荐",
      "智能歌单",
      "智能混音",
      "情感矩阵",
      "听歌报告",
      "听歌记录",
      "均衡器",
      "交叉淡入",
      "睡眠定时",
      "格式转换",
      "音频剪辑",
      "离线缓存",
      "备份恢复",
      "专业工具",
    ]);

    const panelCases: Array<
      [string, string, keyof ReturnType<typeof usePanelStore.getState>["panels"]]
    > = [
      ["歌词", "歌词设置", "lyricSettings"],
      ["发现", "情感矩阵", "emotionMatrix"],
      ["工具", "交叉淡入", "crossfadeMixer"],
      ["工具", "睡眠定时", "sleepTimer"],
      ["工具", "格式转换", "formatConverter"],
      ["工具", "备份恢复", "backupRestore"],
      ["工具", "专业工具", "professionalTools"],
    ];

    for (const [hubLabel, itemLabel, panelKey] of panelCases) {
      usePanelStore.getState().closeAllPanels();
      const hubBtn = Array.from(container.querySelectorAll("button")).find(
        (button) => button.textContent?.trim() === hubLabel
      );
      await act(async () =>
        hubBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))
      );
      const itemBtn = Array.from(container.querySelectorAll("div.z-\\[9999\\] button")).find(
        (button) =>
          button.querySelector("span.text-\\[12\\.5px\\]")?.textContent?.trim() === itemLabel
      );
      expect(itemBtn).toBeDefined();
      await act(async () =>
        itemBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))
      );
      expect(usePanelStore.getState().panels[panelKey]).toBe(true);
    }
  });

  it("renders keyboardShortcuts and settings quick actions exactly once in both wide and compact modes", async () => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    // Wide mode
    stubViewport(false);
    await act(async () => root.render(<AppleUnifiedNavIsland />));
    expect(container.querySelectorAll('button[title="键盘快捷键"]')).toHaveLength(1);
    expect(container.querySelectorAll('button[title="偏好设置"]')).toHaveLength(1);

    // Compact mode
    stubViewport(true);
    await act(async () => root.render(<AppleUnifiedNavIsland />));
    const moreBtn = container.querySelector('button[title="更多快捷操作"]');
    expect(moreBtn).not.toBeNull();
    await act(async () =>
      moreBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))
    );
    expect(container.querySelectorAll('button[title="键盘快捷键"]')).toHaveLength(1);
    expect(container.querySelectorAll('button[title="偏好设置"]')).toHaveLength(1);
  });

  it("routes the stage 音源 action directly to the unified SourceManagementModal", async () => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    stubViewport(false);
    await act(async () => root.render(<AppleUnifiedNavIsland />));

    const stageHub = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent?.trim() === "舞台"
    );
    expect(stageHub).toBeDefined();
    await act(async () =>
      stageHub?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))
    );

    const sourceBtn = Array.from(container.querySelectorAll("div.z-\\[9999\\] button")).find(
      (button) => button.querySelector("span.text-\\[12\\.5px\\]")?.textContent?.trim() === "音源"
    );
    expect(sourceBtn).toBeDefined();
    await act(async () =>
      sourceBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))
    );

    expect(useSourceConfigStore.getState().isManagementModalOpen).toBe(true);
    expect(useSourceConfigStore.getState().activeManagementTab).toBe("matrix");
  });
});
