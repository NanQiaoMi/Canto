import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useToastStore } from "@/store/toastStore";
import { useUiShellStore } from "@/store/uiShellStore";
import { GlassToastContainer } from "./GlassToast";

const route = vi.hoisted(() => ({ path: "/data-manager" }));
vi.mock("next/navigation", () => ({ usePathname: () => route.path }));

describe("通知", () => {
  let host: HTMLDivElement;
  let root: Root;
  const say = (...args: Parameters<ReturnType<typeof useToastStore.getState>["showToast"]>) =>
    act(async () => useToastStore.getState().showToast(...args));
  const rows = () => [...host.querySelectorAll("[role=status], [role=alert]")];

  beforeEach(async () => {
    vi.useFakeTimers();
    route.path = "/data-manager";
    useToastStore.setState({ toasts: [] });
    useUiShellStore.setState({ currentView: "home" });
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    await act(async () => root.render(<GlassToastContainer />));
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.useRealTimers();
  });

  it("几条同时来写在一张纸条上，重复的话只说一遍，关一次全关", async () => {
    await say("导入了 12 首", "success");
    await say("网络不通", "error");
    await say("导入了 12 首", "success");
    expect(host.querySelectorAll("[aria-label=关闭提示]")).toHaveLength(1);
    expect(rows().map((row) => row.textContent)).toEqual(["网络不通", "导入了 12 首"]);
    await act(async () => host.querySelector<HTMLElement>("[aria-label=关闭提示]")!.click());
    expect(useToastStore.getState().toasts).toEqual([]);
  });

  it("每条的撤销各管各的，按 Ctrl+Z 撤最后一条", async () => {
    const undo = [vi.fn(), vi.fn()];
    for (const run of undo)
      await say("移除了 1 首", "info", 5000, { action: { label: "撤销", run } });
    expect(rows()).toHaveLength(2);
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true }));
    });
    expect(undo.map((run) => run.mock.calls.length)).toEqual([0, 1]);
    expect(rows()).toHaveLength(1);
  });

  it("换歌只在可视化页说，曲库的播放条上已经写着", async () => {
    await say("正在播放: 《晴天》· 周杰伦", "success");
    expect(rows()).toHaveLength(0);
    route.path = "/";
    await act(async () => useUiShellStore.setState({ currentView: "visualization" }));
    expect(rows()[0].textContent).toBe("晴天周杰伦");
  });
});
