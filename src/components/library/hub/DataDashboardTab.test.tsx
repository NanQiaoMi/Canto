import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePlaylistStore } from "@/store/playlistStore";
import { useStorageAnalyticsStore } from "@/store/useStorageAnalyticsStore";
import type { Song } from "@/types/song";
import { DataDashboardTab } from "./DataDashboardTab";

const MB = 1024 * 1024;
const song = (id: string, more: Partial<Song> = {}): Song => ({
  id,
  title: id,
  artist: "甲",
  duration: 200,
  source: "local",
  format: "mp3",
  ...more,
});

let container: HTMLDivElement;
let root: Root;
const changeSubView = vi.fn();
const render = () =>
  act(async () =>
    root.render(<DataDashboardTab onNavigateTab={vi.fn()} onChangeSubView={changeSubView} />)
  );
const part = (id: string) => container.querySelector(`li[data-part="${id}"]`)!.textContent;

beforeEach(() => {
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  usePlaylistStore.setState({ songs: [song("a"), song("a", { id: "b" }), song("c")] });
  useStorageAnalyticsStore.setState((state) => ({
    lastUpdated: 1,
    storageDetails: {
      ...state.storageDetails,
      localMusicBytes: 750 * MB,
      localMusicCount: 3,
      offlineAudioBytes: 245 * MB,
      offlineAudioCount: 8,
      coversBytes: 4 * MB,
      savedBytes: MB,
      totalUsageBytes: 1000 * MB,
      quotaBytes: 0,
    },
  }));
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("存储总览", () => {
  it("每一类写着多大、占几成；太少的只写字，不在唱片上画", async () => {
    await render();
    expect(part("music")).toBe("导入的歌3 首750.00 MB75%");
    expect(part("art")).toContain("不到 1%");
    expect(part("saved")).toBe("歌单、记录、设置和备份1.00 MB不到 1%");
    expect(part("lyrics")).toContain("没有");
    expect(container.querySelector('li[data-part="rest"]')).toBeNull();
    const rings = [...container.querySelectorAll("[data-storage-disc] g")];
    expect(rings.map((ring) => ring.getAttribute("data-part"))).toEqual(["music", "offline"]);
  });

  it("浏览器没说上限就不写上限；重复的歌能去整理", async () => {
    await render();
    expect(container.textContent).not.toContain("最多能用");
    expect(container.textContent).toContain("多出来 1 份");
    const go = [...container.querySelectorAll("button")].find((b) => b.textContent === "去整理")!;
    act(() => go.click());
    expect(changeSubView).toHaveBeenCalledWith("health");
  });

  it("还没算完就说在算，不摆数字", async () => {
    useStorageAnalyticsStore.setState({ lastUpdated: 0, isAnalyzing: true });
    await render();
    expect(container.textContent).toBe("正在算占了多少");
  });
});
