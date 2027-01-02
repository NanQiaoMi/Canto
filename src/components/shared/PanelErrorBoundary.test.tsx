import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PanelErrorBoundary } from "./PanelErrorBoundary";

let container: HTMLDivElement;
let root: Root;
let broken: boolean;

function Panel() {
  if (broken) throw new Error("坏了");
  return <p>面板内容</p>;
}

const click = (text: string) => {
  const button = [...container.querySelectorAll("button")].find((b) => b.textContent === text);
  if (!button) throw new Error(`no button ${text}`);
  act(() => button.click());
};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.spyOn(console, "error").mockImplementation(() => {});
  broken = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

describe("PanelErrorBoundary", () => {
  it("说明哪一页出错，修好后能再试一次", () => {
    act(() =>
      root.render(
        <PanelErrorBoundary panelName="统计">
          <Panel />
        </PanelErrorBoundary>
      )
    );
    expect(container.querySelector("[role=alert]")?.textContent).toContain("「统计」没能打开");
    expect(container.textContent).toContain("坏了");

    broken = false;
    click("再试一次");
    expect(container.textContent).toBe("面板内容");
  });

  it("包着整个界面时铺满整页，不给关不掉的「关闭」", () => {
    act(() =>
      root.render(
        <PanelErrorBoundary panelName="应用主界面" wholePage>
          <Panel />
        </PanelErrorBoundary>
      )
    );
    expect(container.querySelector("h1")?.textContent).toBe("这里出错了");
    expect([...container.querySelectorAll("button")].map((b) => b.textContent)).toEqual([
      "重新打开",
    ]);
  });

  it("关闭会通知外层；静默模式什么都不显示", () => {
    const onClose = vi.fn(() => {
      broken = false;
    });
    act(() =>
      root.render(
        <PanelErrorBoundary onClose={onClose}>
          <Panel />
        </PanelErrorBoundary>
      )
    );
    click("关闭");
    expect(onClose).toHaveBeenCalledTimes(1);

    broken = true;
    act(() =>
      root.render(
        <PanelErrorBoundary key="silent" silent>
          <Panel />
        </PanelErrorBoundary>
      )
    );
    expect(container.textContent).toBe("");
  });
});
