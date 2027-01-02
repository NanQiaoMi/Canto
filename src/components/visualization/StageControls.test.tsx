import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({
  default: ({ unoptimized: _unoptimized, ...props }: { unoptimized?: boolean }) => (
    <img alt="" {...props} />
  ),
}));

import { EFFECTS } from "@/lib/visualization/effects";
import { usePlayerStore } from "@/store/playerStore";
import { useRecordingStore } from "@/store/recordingStore";
import type { Song } from "@/types/song";
import { StageControls } from "./StageControls";

let root: Root;
let host: HTMLDivElement;
const onPick = vi.fn();
const onClose = vi.fn();

const show = async (current: (typeof EFFECTS)[number]["id"] = "nebulaField") => {
  await act(async () =>
    root.render(
      <StageControls
        isShown
        current={current}
        onPick={onPick}
        isFullscreen={false}
        onFullscreen={() => undefined}
        onSettings={() => undefined}
        onRecord={() => undefined}
        onClose={onClose}
      />
    )
  );
};
const layer = () => host.querySelector<HTMLElement>("[data-stage-controls]")!;
const play = (song: Partial<Song>) =>
  usePlayerStore.setState({
    currentSong: {
      id: "s",
      title: "夜里",
      artist: "甲;乙",
      duration: 60,
      source: "local",
      ...song,
    },
  });

beforeEach(() => {
  vi.useFakeTimers();
  usePlayerStore.setState(usePlayerStore.getInitialState(), true);
  useRecordingStore.setState(useRecordingStore.getInitialState(), true);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("可视化页的字和按钮", () => {
  it("只写量到的格式；不知道就不写", async () => {
    play({});
    await show();
    expect(host.textContent).toContain("甲、乙");
    expect(host.textContent).not.toMatch(/hi-?res|无损|kHz|kbps/i);

    await act(async () => play({ format: "flac", sampleRate: 44100 }));
    expect(host.textContent).toContain("FLAC 44.1kHz");
  });

  it("每个按钮都有名字，14 种画面都在", async () => {
    play({});
    await show();
    for (const button of host.querySelectorAll("button")) {
      expect(button.getAttribute("aria-label") || button.textContent).toBeTruthy();
    }
    expect(host.querySelectorAll('[role="radio"]')).toHaveLength(14);
    expect(host.querySelector('[aria-checked="true"]')?.textContent).toBe("星海漫游");
  });

  it("胶片上左右键换画面，到头绕回去，不再传给全局快捷键", async () => {
    const outside = vi.fn();
    window.addEventListener("keydown", outside);
    await show("cinematicLyricDrift");
    const film = host.querySelector('[role="radiogroup"]')!;
    const press = (key: string) =>
      act(async () => film.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })));
    await press("ArrowLeft");
    expect(onPick).toHaveBeenLastCalledWith("gravitationalField");
    await press("ArrowRight");
    expect(onPick).toHaveBeenLastCalledWith("orientalLandscape");
    expect(outside).not.toHaveBeenCalled();
    window.removeEventListener("keydown", outside);
  });

  it("3 秒不动就收起，按键、手指都能叫回来，浏览器补发的不算", async () => {
    await show();
    const isAsleep = () => layer().hasAttribute("data-asleep");
    const rest = () => act(async () => vi.advanceTimersByTime(3100));
    expect(isAsleep()).toBe(false);
    await rest();
    expect(isAsleep()).toBe(true);

    const still = new MouseEvent("pointermove");
    Object.defineProperties(still, { movementX: { value: 0 }, movementY: { value: 0 } });
    await act(async () => window.dispatchEvent(still));
    expect(isAsleep()).toBe(true);

    for (const event of [new KeyboardEvent("keydown", { key: "Tab" }), new Event("pointerdown")]) {
      await act(async () => window.dispatchEvent(event));
      expect(isAsleep()).toBe(false);
      await rest();
      expect(isAsleep()).toBe(true);
    }
  });

  it("正在录的时候，按钮上写着录了多久", async () => {
    await show();
    await act(async () => useRecordingStore.setState({ status: "recording", recordingTime: 72 }));
    expect(host.textContent).toContain("正在录 1:12");
  });
});
