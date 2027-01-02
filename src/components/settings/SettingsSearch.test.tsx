import { act } from "react";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { rememberLoudness } from "@/lib/audio/loudnessBook";
import { findSetting, revealSetting } from "@/lib/settings/revealSetting";
import { visualPack } from "@/lib/visualization/visualPack";
import { wantedTab } from "@/store/actions/settingActions";
import { usePanelStore } from "@/store/panelStore";
import { usePlayerStore } from "@/store/playerStore";
import type { Song } from "@/types/song";
import { SETTING_PLACES } from "./settingsIndex";
import { SettingsPanel } from "./SettingsPanel";

const sourceOf = (dir: string): string =>
  readdirSync(dir, { withFileTypes: true })
    .map((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return sourceOf(path);
      const isPage = /\.tsx$/.test(entry.name) && !/\.test\.|SettingsSearch/.test(entry.name);
      return isPage ? readFileSync(path, "utf8") : "";
    })
    .join("\n");

describe("设置搜索", () => {
  let container: HTMLDivElement;
  let root: Root;
  const onClose = vi.fn();
  const search = (text: string) =>
    act(async () => {
      const input = container.querySelector<HTMLInputElement>('[aria-label="找一项设置"]')!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });

  beforeEach(async () => {
    usePanelStore.setState(usePanelStore.getInitialState(), true);
    onClose.mockClear();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () =>
      root.render(<SettingsPanel isOpen onClose={onClose} onOpenEQ={() => undefined} />)
    );
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("每首歌差不多响：默认关着，打开后照实说这首调了多少", async () => {
    const row = () => container.querySelector('[role="switch"][aria-label="每首歌差不多响"]')!;
    const text = () => row().parentElement!.textContent;
    rememberLoudness("loud", -8);
    usePlayerStore.setState({ currentSong: { id: "loud", source: "local" } as Song });
    expect(row().getAttribute("aria-checked")).toBe("false");
    await act(async () => (row() as HTMLButtonElement).click());
    expect(text()).toContain("这首调轻了 6 分贝");
    await act(async () =>
      usePlayerStore.setState({ currentSong: { id: "online", source: "netease" } as Song })
    );
    expect(text()).toContain("没有存在本机");
    await act(async () => (row() as HTMLButtonElement).click());
    usePlayerStore.setState({ currentSong: null });
  });

  it("索引里的名字和界面上写的一字不差", () => {
    const text = sourceOf(join(process.cwd(), "src/components"));
    for (const { items, sheet } of SETTING_PLACES) {
      for (const [label] of items) expect(text, label).toContain(label);
      if (sheet) expect(text, sheet).toContain(`title="${sheet}"`);
    }
  });

  it("别的面板里的也能找到，点了到那一页", async () => {
    expect(container.textContent).not.toContain("在别的地方");
    await search("描边");
    expect(container.textContent).toContain("文字描边");
    expect(container.textContent).toContain("在歌词样式，效果");
    const go = container.querySelector<HTMLElement>('[aria-label^="去看文字描边"]');
    await act(async () => go?.click());
    expect(onClose).toHaveBeenCalled();
    expect(usePanelStore.getState().panels.lyricSettings).toBe(true);
    expect(wantedTab.get()).toEqual({ panel: "lyricSettings", tab: "effects" });
  });

  it("用平常说的话也能搜到，几个词不论先后", async () => {
    await search("恢复出厂");
    expect(container.textContent).toContain("清空设置和记录");
    await search("歌词 字体");
    expect(container.textContent).toContain("字号");
    await search("DSD 转换");
    await act(async () =>
      container.querySelector<HTMLElement>('[aria-label^="去看DSD 转换"]')!.click()
    );
    expect(usePanelStore.getState().panels.dsdConverter).toBe(true);
    await search("整理曲库");
    expect(container.textContent).toContain("曲库有变化时自动看一遍");
  });

  it("没添加可视化：设置里没有它，搜得到去哪里添加；添加了就都在", async () => {
    expect(container.textContent).not.toContain("全屏可视化");
    await search("可视化");
    expect(container.textContent).not.toContain("可视化的画质");
    await act(async () =>
      container.querySelector<HTMLElement>('[aria-label^="去看拓展"]')!.click()
    );
    expect(usePanelStore.getState().panels.extensions).toBe(true);
    await act(async () => visualPack.set(true));
    await search("画面效果");
    expect(container.textContent).toContain("可视化的画质");
    await search("可视化");
    expect(container.textContent).toContain("全屏可视化");
    visualPack.set(false);
  });

  it("音量和速度在前，音效那组只留真有用的两个入口", () => {
    const inGroup = (name: string) =>
      container.querySelector(`section[aria-label="${name}"]`)?.textContent;
    expect(container.querySelectorAll("section").length).toBe(4);
    expect(inGroup("声音")).toMatch(/音量.*静音.*播放速度/);
    expect(inGroup("声音")).not.toContain("重低音");
    expect(inGroup("音效")).toMatch(/均衡器.*打开.*音效.*打开/);
    expect(container.querySelectorAll("section[aria-label=音效] input")).toHaveLength(0);
  });

  it("都没有时说没有", async () => {
    await search("洗衣机");
    expect(container.textContent).toContain("没有叫「洗衣机」的设置");
  });
});

describe("指给人看", () => {
  afterEach(() => vi.useRealTimers());

  it("等面板出来再找，标出那一行，焦点放到能调的东西上", () => {
    vi.useFakeTimers();
    revealSetting("歌词", "字号");
    const sheet = document.createElement("div");
    sheet.innerHTML = `<div role="dialog" aria-label="歌词"><div data-setting><input aria-label="字号"></div></div>`;
    document.body.appendChild(sheet);
    vi.advanceTimersByTime(100);
    const row = sheet.querySelector<HTMLElement>("[data-setting]")!;
    expect(row.dataset.found).toBe("");
    expect(document.activeElement).toBe(sheet.querySelector("input"));
    vi.advanceTimersByTime(3000);
    expect(row.dataset.found).toBeUndefined();
    expect(findSetting(sheet, "没有的")).toBeNull();
    sheet.remove();
  });
});
