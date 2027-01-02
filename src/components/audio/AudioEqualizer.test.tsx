import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AudioEngine } from "@/lib/audio/AudioEngine";
import { EQ_SLOTS, fromStoredBands } from "@/lib/audio/eqResponse";
import { DEFAULT_EQ_PRESETS, useEQStore } from "@/store/eqStore";
import { AudioEqualizer } from "./AudioEqualizer";

let root: Root;
let host: HTMLDivElement;

const button = (text: string) =>
  [...document.querySelectorAll("button")].find((item) => item.textContent === text)!;
const click = (element: HTMLElement) => act(() => element.click());
const type = (input: HTMLInputElement, value: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
const slider = (name: string) =>
  document.querySelector<HTMLInputElement>(`input[aria-label="${name} 增益"]`)!;

beforeEach(() => {
  localStorage.clear();
  useEQStore.setState({
    isEQEnabled: true,
    eqBands: DEFAULT_EQ_PRESETS.flat,
    currentEQPreset: "flat",
    eqPresets: [],
    selectedPresetId: null,
  });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root.render(<AudioEqualizer isOpen onClose={() => undefined} />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

describe("均衡器面板", () => {
  it("每个滑杆写进自己标的频率，关着时一拖就打开", () => {
    act(() => useEQStore.getState().setEQEnabled(false));
    type(slider("1 kHz"), "5");

    const { eqBands, isEQEnabled } = useEQStore.getState();
    expect(eqBands[EQ_SLOTS[5]]).toBe(5);
    expect(eqBands.filter(Boolean)).toHaveLength(1);
    expect(isEQEnabled).toBe(true);
    expect(document.body.textContent).toContain("整体先降了 5 分贝");
  });

  it("听原声只在调过时能按，再拖一下就回到调过的", () => {
    const compare = vi.spyOn(AudioEngine.getInstance(), "setEQComparing");
    expect(button("听原声").disabled).toBe(true);

    click(button("重低音"));
    click(button("听原声"));
    expect(compare).toHaveBeenLastCalledWith(true);
    expect(document.body.textContent).toContain("正在听原声");

    type(slider("64 Hz"), "3");
    expect(compare).toHaveBeenLastCalledWith(false);
  });

  it("自己调的能存、能换回来、能删；同名的只留新的一份", () => {
    const name = () =>
      document.querySelector<HTMLInputElement>('input[aria-label="给现在的音色起个名字"]')!;
    type(slider("125 Hz"), "4");
    type(name(), "夜里听");
    click(button("存下来"));
    type(slider("125 Hz"), "2");
    type(name(), "夜里听");
    click(button("换成这份"));
    expect(useEQStore.getState().eqPresets).toHaveLength(1);

    click(button("平坦"));
    click(button("夜里听"));
    expect(fromStoredBands(useEQStore.getState().eqBands)[2]).toBe(2);

    click(button("删掉「夜里听」"));
    expect(useEQStore.getState().eqPresets).toHaveLength(0);
  });
});
