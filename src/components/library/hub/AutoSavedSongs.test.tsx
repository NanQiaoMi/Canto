import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CachedNetworkAudioMeta } from "@/services/networkAudioCache";
import { wantedPlace } from "@/store/actions/storageActions";
import { useStorageAnalyticsStore } from "@/store/useStorageAnalyticsStore";
import { AutoSavedSongs } from "./AutoSavedSongs";

const mocks = vi.hoisted(() => ({
  list: vi.fn<() => Promise<CachedNetworkAudioMeta[]>>(),
  remove: vi.fn(async (_key: string) => undefined),
  clear: vi.fn(async () => undefined),
}));
vi.mock("@/services/networkAudioCache", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/networkAudioCache")>()),
  getAllCachedAudioMeta: mocks.list,
  getCacheStats: async () => ({ count: 0, totalSizeBytes: 0 }),
  deleteCachedAudio: mocks.remove,
  clearAllNetworkCache: mocks.clear,
}));

const item = (songId: string, lastPlayedAt: number) =>
  ({
    cacheKey: `qq:${songId}`,
    songId,
    source: "qq",
    title: songId,
    artist: "甲",
    fileSize: 3_000_000,
    lastPlayedAt,
  }) as unknown as CachedNetworkAudioMeta;
let container: HTMLDivElement;
let root: Root;
const mount = () => act(async () => root.render(<AutoSavedSongs />));
const click = (name: string) =>
  act(async () =>
    [...container.querySelectorAll<HTMLElement>("button")]
      .find((b) => b.textContent === name || b.getAttribute("aria-label") === name)!
      .click()
  );

beforeEach(() => {
  vi.clearAllMocks();
  useStorageAnalyticsStore.setState({ refreshAnalytics: async () => undefined });
  mocks.list.mockResolvedValue([item("早听的", 1), item("刚听的", 2)]);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("听过自动存下的歌", () => {
  it("刚听的在前；单删一首，清空先问", async () => {
    await mount();
    expect(container.textContent).toContain("听过自动存下的 2 首");
    const text = container.textContent!;
    expect(text.indexOf("刚听的")).toBeLessThan(text.indexOf("早听的"));
    await click("删掉存下的 早听的");
    expect(mocks.remove).toHaveBeenCalledTimes(1);
    await click("清空自动存下的");
    expect(mocks.clear).not.toHaveBeenCalled();
    await click("清掉 2 首");
    expect(mocks.clear).toHaveBeenCalledTimes(1);
  });

  it("一首也没有时说怎么才会有", async () => {
    mocks.list.mockResolvedValue([]);
    await mount();
    expect(container.textContent).toContain("还没有存下的");
  });

  it("读不出来说原因、能重试，不说成是空的", async () => {
    mocks.list.mockRejectedValueOnce(new Error("数据库打不开"));
    await mount();
    expect(container.textContent).toContain("数据库打不开");
    expect(container.textContent).not.toContain("还没有存下的");
    await click("重试");
    expect(container.textContent).toContain("刚听的");
    expect(container.textContent).not.toContain("数据库打不开");
  });

  it("从别处过来时焦点落在这一段", async () => {
    wantedPlace.set("autosaved");
    await mount();
    expect(document.activeElement?.getAttribute("data-place")).toBe("autosaved");
    expect(wantedPlace.get()).toBeNull();
  });
});
