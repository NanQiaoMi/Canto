import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useLyricSettingsStore } from "@/store/lyricSettingsStore";
import { usePlayerStore } from "@/store/playerStore";
import { LyricSamples } from "./LyricSamples";

let container: HTMLDivElement;
let root: Root;
const sample = (name: string) =>
  container.querySelector<HTMLButtonElement>(`button[aria-label^="${name}，"]`)!;
const inUse = () =>
  [...container.querySelectorAll('[aria-pressed="true"]')].map(
    (item) => item.getAttribute("aria-label")?.split("，")[0]
  );
const settings = () => useLyricSettingsStore.getState();

beforeEach(async () => {
  settings().resetSettings();
  usePlayerStore.setState({
    currentSong: {
      id: "a",
      title: "歌名",
      artist: "歌手",
      lyrics: "[00:00.00]第一句\n[00:10.00]第二句",
    } as never,
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root.render(<LyricSamples />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  usePlayerStore.setState({ currentSong: null });
});

describe("歌词样张", () => {
  it("三个方案和五种配色都印着正在唱的这句", () => {
    const samples = [...container.querySelectorAll("button")];
    expect(samples).toHaveLength(8);
    for (const item of samples) expect(item.textContent).toContain("第一句");
  });

  it("从存着的设置认出在用哪个，关掉再打开也不丢", async () => {
    expect(inUse()).toEqual(["默认"]);
    await act(async () => sample("阅读").click());
    expect(settings().fontSize).toBe(18);
    expect(inUse()).toEqual(["阅读"]);
    await act(async () => root.unmount());
    root = createRoot(container);
    await act(async () => root.render(<LyricSamples />));
    expect(inUse()).toEqual(["阅读"]);
  });

  it("换配色留着字号、行距、对齐和方案", async () => {
    await act(async () => sample("影院").click());
    await act(async () => settings().setAlignment("center"));
    await act(async () => sample("霓虹").click());
    expect(settings()).toMatchObject({
      fontSize: 22,
      alignment: "center",
      currentLineColor: "#00ff88",
    });
    expect(inUse()).toEqual(["影院", "霓虹"]);
  });

  it("动过字号就不再算在用那个方案", async () => {
    await act(async () => sample("阅读").click());
    await act(async () => settings().setFontSize(20));
    expect(inUse()).not.toContain("阅读");
  });
});
