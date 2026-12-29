import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const recorder = vi.hoisted(() => ({ stop: vi.fn(), finish: (_video: Blob) => {} }));
vi.mock("@/lib/visualization/stageRecorder", () => ({
  RECORD_FPS: 30,
  RECORD_MB_PER_MINUTE: 60,
  canRecord: () => true,
  recordStage: (_canvas: HTMLCanvasElement, onDone: (video: Blob) => void) => {
    recorder.finish = onDone;
    return { stop: recorder.stop };
  },
}));

import { usePlayerStore } from "@/store/playerStore";
import { useRecordingStore } from "@/store/recordingStore";
import { RecordingPanel } from "./RecordingPanel";

let root: Root;
let host: HTMLDivElement;
const onClose = vi.fn();
const canvas = createRef<HTMLCanvasElement>();

const show = (isOpen: boolean, isShown = true) =>
  act(async () =>
    root.render(
      <>
        <canvas ref={canvas} />
        <RecordingPanel
          isOpen={isOpen}
          isShown={isShown}
          hasExtras={false}
          frameSize="1400 × 900"
          onClose={onClose}
          onOpen={() => undefined}
          canvasRef={canvas}
        />
      </>
    )
  );
const click = (name: string) =>
  act(async () =>
    [...host.querySelectorAll("button")].find((item) => item.textContent === name)!.click()
  );

beforeEach(() => {
  usePlayerStore.setState(usePlayerStore.getInitialState(), true);
  useRecordingStore.setState(useRecordingStore.getInitialState(), true);
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:x");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("录下来", () => {
  it("录之前说清多大、有没有声音", async () => {
    await show(true);
    expect(host.textContent).toContain("1400 × 900");
    expect(host.textContent).toContain("还没放歌，录出来没有声音");
  });

  it("收起这张纸接着录，离开可视化页才停", async () => {
    await show(true);
    await click("开始录");
    expect(onClose).toHaveBeenCalled();
    await show(false);
    expect(recorder.stop).not.toHaveBeenCalled();
    expect(useRecordingStore.getState().status).toBe("recording");
    await show(false, false);
    expect(recorder.stop).toHaveBeenCalledTimes(1);
  });

  it("没存就丢要先问；问的时候 Esc 只收问话", async () => {
    await show(true);
    await click("开始录");
    await act(async () => recorder.finish(new Blob(["v"])));
    onClose.mockClear();
    await click("不要了");
    await act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(onClose).not.toHaveBeenCalled();
    expect(useRecordingStore.getState().status).toBe("ready");
    await click("不要了");
    await click("丢掉");
    expect(useRecordingStore.getState().status).toBe("idle");
  });
});
