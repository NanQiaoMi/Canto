import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SOUND_LOOKS } from "@/lib/audio/soundLooks";
import { soundStage } from "@/lib/audio/soundStage";
import { usePlayerStore } from "@/store/playerStore";
import { useSoundLookStore } from "@/store/soundLookStore";
import { drawLook } from "./lookMarks";
import { SoundLooksPanel } from "./SoundLooksPanel";

let container: HTMLElement;
let root: Root;
const set = vi.spyOn(soundStage, "set").mockImplementation(() => {});
const button = (text: string) =>
  [...container.querySelectorAll("button")].find(
    (b) => (b.querySelector("b") ?? b).textContent === text
  )!;
const press = (text: string) => act(async () => button(text).click());
const pressed = (text: string) => button(text).getAttribute("aria-pressed");

beforeEach(async () => {
  set.mockClear();
  useSoundLookStore.setState(useSoundLookStore.getInitialState());
  usePlayerStore.setState({ isPlaying: true });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await act(async () => root.render(<SoundLooksPanel isOpen onClose={() => {}} />));
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  usePlayerStore.setState({ isPlaying: false });
});

describe("音效页", () => {
  it("一开始是原声，没选过就没有滑块", () => {
    for (const look of SOUND_LOOKS) expect(useSoundLookStore.getState().look).not.toBe(look);
    expect(container.querySelector("input")).toBeNull();
    expect(button("听原声").disabled).toBe(true);
    expect(container.querySelectorAll("[aria-pressed=true]")).toHaveLength(0);
  });

  it("点一种就听到，只有一种开着，再点关掉", async () => {
    await press("房间");
    expect(set).toHaveBeenLastCalledWith("room", 0.5);
    await press("老磁带");
    expect(set).toHaveBeenLastCalledWith("tape", 0.5);
    expect([pressed("房间"), pressed("老磁带")]).toEqual(["false", "true"]);
    await press("老磁带");
    expect(set).toHaveBeenLastCalledWith(null, 0.5);
  });

  it("听原声能来回切，深浅各记各的；动滑块就切回来听", async () => {
    await press("现场");
    act(() => useSoundLookStore.getState().setDepth(80));
    expect(set).toHaveBeenLastCalledWith("live", 0.8);
    await press("听原声");
    expect(set).toHaveBeenLastCalledWith(null, 0.8);
    expect(pressed("听原声")).toBe("true");
    expect(container.textContent).toContain("回到现场");
    await press("听原声");
    expect(set).toHaveBeenLastCalledWith("live", 0.8);
    await press("更宽");
    expect(set).toHaveBeenLastCalledWith("wide", 0.5);
    await press("听原声");
    act(() => useSoundLookStore.getState().setDepth(20));
    expect(set).toHaveBeenLastCalledWith("wide", 0.2);
    expect(useSoundLookStore.getState().depths.live).toBe(80);
  });

  it("没在放歌时说清楚为什么听不到", async () => {
    await act(async () => usePlayerStore.setState({ isPlaying: false }));
    expect(container.textContent).toContain("现在没在放歌");
  });
});

it("六张图深浅不同线就不同，没有画坏的数", () => {
  for (const look of SOUND_LOOKS) {
    const [light, deep] = [0, 1].map((depth) => drawLook(look, depth).join(" "));
    expect(light, look).not.toBe(deep);
    expect(light + deep).not.toMatch(/NaN|Infinity|undefined/);
  }
});
