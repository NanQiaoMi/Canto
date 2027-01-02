import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ParsedCUE } from "@/lib/audio/cueParser";

vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  motion: {
    div: "div",
  },
}));

const cutting = vi.hoisted(() => ({ run: vi.fn(), terminateAll: vi.fn() }));

vi.mock("@/lib/audio/trackCutting", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/audio/trackCutting")>()),
  runTrackCuttingWorkerTask: cutting.run,
}));

vi.mock("@/lib/audio/workerPool", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/audio/workerPool")>()),
  createAudioWorkerPool: () => ({ terminateAll: cutting.terminateAll }),
}));

const CUE_TEXT = `PERFORMER "Test Artist"
FILE "album.wav" WAVE
TRACK 01 AUDIO
TITLE "Intro"
INDEX 01 00:00:00
TRACK 02 AUDIO
TITLE "Finale/Live"
INDEX 01 03:00:00`;

function setInputFile(input: HTMLInputElement, file: File) {
  Object.defineProperty(input, "files", {
    value: [file],
    configurable: true,
  });
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

async function flushFileInput() {
  await new Promise((resolve) => setTimeout(resolve, 20));
}

const findButton = (container: HTMLElement, text: string) =>
  [...container.querySelectorAll("button")].find((item) => item.textContent?.includes(text));

/** Chooses the CUE sheet first, then the album: either order has to work. */
async function loadAlbum(container: HTMLElement) {
  await act(async () => {
    setInputFile(container.querySelector('input[accept=".cue"]')!, new File([CUE_TEXT], "a.cue"));
    await flushFileInput();
  });
  await act(async () => {
    setInputFile(container.querySelector('input[accept^="audio/*"]')!, new File(["x"], "a.flac"));
    await flushFileInput();
  });
}

async function renderTrackCutter() {
  const { default: TrackCutter } = await import("./TrackCutter");

  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);

  await act(async () => {
    root.render(<TrackCutter isOpen={true} onClose={() => undefined} />);
  });

  return { container, root };
}

const parsedCue: ParsedCUE = {
  title: "Live Album",
  performer: "Test Artist",
  file: "album.wav",
  totalDuration: 360,
  tracks: [
    {
      number: 1,
      type: "AUDIO",
      title: "Intro",
      performer: "Test Artist",
      indices: [{ number: 1, minutes: 0, seconds: 0, frames: 0 }],
    },
    {
      number: 2,
      type: "AUDIO",
      title: "Finale",
      performer: "Test Artist",
      indices: [{ number: 1, minutes: 3, seconds: 0, frames: 0 }],
    },
  ],
};

describe("TrackCutter", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
    vi.spyOn(window, "alert").mockImplementation(() => undefined);
  });

  afterEach(() => {
    document.body.innerHTML = "";
    vi.restoreAllMocks();
  });

  it("shows invalid CUE feedback inside the panel instead of using a blocking alert", async () => {
    const { container, root } = await renderTrackCutter();
    const cueInput = container.querySelector('input[accept=".cue"]') as HTMLInputElement;

    await act(async () => {
      setInputFile(cueInput, new File([""], "empty.cue", { type: "text/plain" }));
      await flushFileInput();
    });

    expect(window.alert).not.toHaveBeenCalled();
    expect(container.textContent).toContain("这份分割表用不了");
    expect(container.textContent).toContain("文件是空的");

    await act(async () => root.unmount());
  });

  it("keeps the no-selected-tracks state visible next to the disabled cut action", async () => {
    const { container, root } = await renderTrackCutter();
    const audioInput = container.querySelector('input[accept^="audio/*"]') as HTMLInputElement;

    await act(async () => {
      setInputFile(
        audioInput,
        new File([new Uint8Array([1, 2, 3])], "album.wav", {
          type: "audio/wav",
        })
      );
      await flushFileInput();
    });

    const { useTrackCuttingStore } = await import("@/store/trackCuttingStore");
    const taskId = useTrackCuttingStore.getState().tasks[0]?.id;
    expect(taskId).toBeDefined();

    await act(async () => {
      useTrackCuttingStore.getState().setParsedCUE(taskId, parsedCue);
      useTrackCuttingStore.getState().deselectAllTracks(taskId);
    });

    expect(container.textContent).toContain("选了 0 / 2");
    expect(container.textContent).toContain("至少选一首");

    await act(async () => root.unmount());
  });

  it("cuts the selected tracks, shows failures, and downloads the finished files", async () => {
    const { container, root } = await renderTrackCutter();
    await loadAlbum(container);

    cutting.run.mockImplementationOnce(async ({ onTrackCompleted, onTrackError }) => {
      onTrackError(1, "音频可能不完整");
      onTrackCompleted(2, new Blob(["cut"], { type: "audio/flac" }));
    });
    await act(async () => findButton(container, "开始切")?.click());

    expect(cutting.run.mock.calls[0][0].request).toMatchObject({
      sourceFormat: "flac",
      totalTracks: 2,
      tracks: [
        { trackNumber: 1, startTime: 0, duration: 180 },
        { trackNumber: 2, startTime: 180, duration: 0 },
      ],
    });
    expect(container.textContent).toContain("1 首没切成");
    expect(container.textContent).toContain("音频可能不完整");
    expect(container.textContent).toContain("切好过 1 首，1 首没切成");

    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement
    ) {
      names.push(this.download);
    });
    URL.createObjectURL = vi.fn(() => "blob:mock");
    await act(async () => findButton(container, "全部下载 1 首")?.click());
    expect(names).toEqual(["02 - Finale_Live.flac"]);

    await act(async () => root.unmount());
  });

  it("returns unfinished tracks to pending when the user cancels", async () => {
    const { container, root } = await renderTrackCutter();
    await loadAlbum(container);

    cutting.run.mockImplementationOnce(({ onTrackCutting }) => {
      onTrackCutting(1, 0);
      return new Promise((_resolve, reject) => {
        cutting.terminateAll.mockImplementationOnce(() => reject(new Error("terminated")));
      });
    });
    await act(async () => findButton(container, "开始切")?.click());
    await act(async () => findButton(container, "停下")?.click());

    const { useTrackCuttingStore } = await import("@/store/trackCuttingStore");
    const { tasks, totalFailed } = useTrackCuttingStore.getState();
    expect(tasks[0].status).toBe("ready");
    expect(tasks[0].tracks.map((track) => track.status)).toEqual(["pending", "pending"]);
    expect(totalFailed).toBe(0);
    expect(findButton(container, "开始切")).toBeDefined();

    await act(async () => root.unmount());
  });

  it("listens to one part, and cuts a short sample when the browser cannot play the file", async () => {
    const played: number[] = [];
    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(async function (
      this: HTMLMediaElement
    ) {
      played.push(this.currentTime);
      if (played.length === 1) throw new Error("unsupported");
    });
    URL.createObjectURL = vi.fn(() => "blob:mock");
    URL.revokeObjectURL = vi.fn();
    const { container, root } = await renderTrackCutter();
    await loadAlbum(container);
    cutting.run.mockImplementationOnce(async ({ onTrackCompleted }) =>
      onTrackCompleted(1, new Blob(["part"], { type: "audio/wav" }))
    );
    cutting.run.mockClear();
    await act(async () => {
      container
        .querySelector('[data-ring="1"]')!
        .dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await flushFileInput();
    });
    expect(cutting.run.mock.calls[0][0].request).toMatchObject({
      format: "wav",
      tracks: [{ trackNumber: 1, startTime: 0, duration: 20 }],
    });
    expect(played).toHaveLength(2);
    expect(findButton(container, "别放了")).toBeDefined();

    await act(async () => root.unmount());
  });
});
