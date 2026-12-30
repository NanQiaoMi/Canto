import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EFFECTS } from "./effects";
import { getStage, setStageSource } from "./stageLoader";
import {
  PACK_PARTS,
  downloadVisualPack,
  dropVisualPack,
  packDownload,
  readVisualPack,
  saveVisualPack,
  visualPack,
} from "./visualPack";

const KEY = "canto_visual_pack";

beforeEach(() => {
  localStorage.clear();
  visualPack.set(false);
  packDownload.set({ status: "idle", images: new Set(), hasCode: false });
});
afterEach(() => {
  setStageSource(null);
  vi.unstubAllGlobals();
});

describe("有没有可视化这个包", () => {
  it("第一次用：没有", () => {
    localStorage.setItem("ui-store-v2", JSON.stringify({ state: { currentView: "player" } }));
    readVisualPack();
    expect(visualPack.get()).toBe(false);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("以前存过画面或参数：算已经添加", () => {
    localStorage.setItem("visualization-store-v1", '{"state":{"currentEffect":"vinylGroove"}}');
    readVisualPack();
    expect(visualPack.get()).toBe(true);
  });

  it("上次就停在可视化页：算已经添加，并且记下来", () => {
    localStorage.setItem(
      "ui-store-v2",
      JSON.stringify({ state: { currentView: "visualization" } })
    );
    readVisualPack();
    localStorage.removeItem("ui-store-v2");
    readVisualPack();
    expect(visualPack.get()).toBe(true);
  });

  it("移除过就一直没有，存过的画面还在", () => {
    const saved = '{"state":{"currentEffect":"vinylGroove"}}';
    localStorage.setItem("visualization-store-v1", saved);
    readVisualPack();
    dropVisualPack();
    readVisualPack();
    expect(visualPack.get()).toBe(false);
    expect(localStorage.getItem("visualization-store-v1")).toBe(saved);
  });

  it("存的东西坏了也不报错", () => {
    localStorage.setItem("ui-store-v2", "{坏的");
    expect(readVisualPack).not.toThrow();
    expect(visualPack.get()).toBe(false);
  });

  it("空间满了：这次有效，并说明没记下来", () => {
    vi.stubGlobal("localStorage", {
      setItem: () => {
        throw new Error("full");
      },
    });
    expect(saveVisualPack(true)).toBe(false);
    expect(visualPack.get()).toBe(true);
  });
});

describe("下载", () => {
  const Stage = () => null;

  it("断在半路留着到手的，再来只下剩下的", async () => {
    const asked: string[] = [];
    let isOffline = true;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        asked.push(url);
        if (isOffline && url.includes("vinylGroove")) throw new Error("offline");
        return new Response("x");
      })
    );
    const source = vi.fn(async () => Stage);
    setStageSource(source);

    expect(await downloadVisualPack()).toBe(false);
    const half = packDownload.get();
    expect(half).toMatchObject({ status: "failed", hasCode: true });
    expect(half.images.size + 1).toBe(PACK_PARTS - 1);

    isOffline = false;
    asked.length = 0;
    expect(await downloadVisualPack()).toBe(true);
    expect(asked).toEqual(["/visualizations/vinylGroove.webp"]);
    expect(source).toHaveBeenCalledTimes(1);
    expect(packDownload.get().status).toBe("idle");
  });

  it("服务器说没有这张图，也算没下载成", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 404 }));
    expect(await downloadVisualPack()).toBe(false);
    expect(packDownload.get().images.size).toBe(0);
  });

  it("正在下载时再点一次，不会下两遍", async () => {
    const fetchMock = vi.fn(async () => new Response("x"));
    vi.stubGlobal("fetch", fetchMock);
    await Promise.all([downloadVisualPack(), downloadVisualPack()]);
    expect(fetchMock).toHaveBeenCalledTimes(EFFECTS.length);
  });

  it("移除后画面从页面上拿掉", async () => {
    vi.stubGlobal("fetch", async () => new Response("x"));
    setStageSource(async () => Stage);
    await downloadVisualPack();
    expect(getStage()).toBe(Stage);
    dropVisualPack();
    expect(getStage()).toBeNull();
  });
});
