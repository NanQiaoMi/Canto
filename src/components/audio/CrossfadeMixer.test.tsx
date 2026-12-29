import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Song } from "@/types/song";

const baseSongs: Song[] = [
  {
    id: "from-song",
    title: "Intro Track",
    artist: "Test Artist",
    album: "Mix Source",
    duration: 180,
    source: "local",
    audioUrl: "stored://from-song",
    format: "mp3",
  },
  {
    id: "to-song",
    title: "Next Track",
    artist: "Test Artist",
    album: "Mix Source",
    duration: 180,
    source: "local",
    audioUrl: "stored://to-song",
    format: "mp3",
  },
];

// Mutable so windowing tests can swap in a 500-song library without remocking.
let songs: Song[] = baseSongs;

const makeSongs = (count: number): Song[] =>
  Array.from({ length: count }, (_, index) => ({
    id: "song-" + index,
    title: "Track " + index,
    artist: "Artist " + index,
    duration: 200,
    source: "local",
  }));

const VIEWPORT_HEIGHT = 256;
// 和 SongPicker.tsx 里的 ROW_HEIGHT 一致
const CROSSFADE_SONG_ROW_HEIGHT = 70;

const mocks = vi.hoisted(() => ({
  renderCrossfadePreview: vi.fn(),
  resolveAudioSourceBlob: vi.fn(),
  detectBPMFromBlob: vi.fn(),
}));

vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  motion: {
    div: "div",
  },
}));

vi.mock("@/store/playlistStore", () => ({
  usePlaylistStore: (selector: (state: { songs: typeof songs }) => unknown) => selector({ songs }),
}));

vi.mock("@/lib/audio/audioSource", () => ({
  resolveAudioSourceBlob: mocks.resolveAudioSourceBlob,
}));

vi.mock("@/lib/audio/crossfadeRenderer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/audio/crossfadeRenderer")>()),
  renderCrossfadePreview: mocks.renderCrossfadePreview,
}));

vi.mock("@/lib/audio/bpmDetector", () => ({
  detectBPMFromBlob: mocks.detectBPMFromBlob,
}));

function clickButton(button: Element | undefined) {
  if (!button) throw new Error("Missing button");
  button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
}

const findButton = (container: HTMLElement, text: string) =>
  Array.from(container.querySelectorAll("button")).find((item) =>
    item.textContent?.startsWith(text)
  );
const solid = (container: HTMLElement, text: string) =>
  Array.from(container.querySelectorAll("button"))
    .filter((item) => item.textContent === text)
    .at(-1);

async function renderMixer() {
  const { default: CrossfadeMixer } = await import("./CrossfadeMixer");

  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);

  await act(async () => {
    root.render(<CrossfadeMixer isOpen={true} onClose={() => undefined} />);
  });

  return { container, root };
}

async function seedPendingCrossfadeTask() {
  const { useCrossfadeStore } = await import("@/store/crossfadeStore");
  useCrossfadeStore.getState().addToQueue("from-song", "to-song", 120, 122);
  return useCrossfadeStore;
}

describe("CrossfadeMixer", () => {
  let originalClientHeight: PropertyDescriptor | undefined;

  beforeEach(async () => {
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.resetModules();
    songs = baseSongs;
    mocks.renderCrossfadePreview.mockReset();
    mocks.resolveAudioSourceBlob.mockReset();
    mocks.detectBPMFromBlob.mockReset();
    originalClientHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientHeight");
    Object.defineProperty(HTMLElement.prototype, "clientHeight", {
      configurable: true,
      get: () => VIEWPORT_HEIGHT,
    });
  });

  afterEach(() => {
    document.body.innerHTML = "";
    vi.unstubAllGlobals();
    if (originalClientHeight) {
      Object.defineProperty(HTMLElement.prototype, "clientHeight", originalClientHeight);
    } else {
      Reflect.deleteProperty(HTMLElement.prototype, "clientHeight");
    }
  });

  it("marks queued tasks preview-only when local crossfade rendering is unavailable", async () => {
    const useCrossfadeStore = await seedPendingCrossfadeTask();
    const { container, root } = await renderMixer();

    await act(async () => clickButton(findButton(container, "过渡片段")));
    await act(async () => clickButton(findButton(container, "开始做")));

    const task = useCrossfadeStore.getState().queue[0];
    expect(task.status).toBe("preview-only");
    expect(task.outputBlob).toBeUndefined();
    expect(task.error).toContain("这个浏览器不支持");
    expect(mocks.resolveAudioSourceBlob).not.toHaveBeenCalled();
    expect(mocks.renderCrossfadePreview).not.toHaveBeenCalled();
    expect(useCrossfadeStore.getState().totalProcessed).toBe(1);

    await act(async () => root.unmount());
  });

  it("renders a real WAV preview blob when local crossfade rendering is available", async () => {
    vi.stubGlobal("OfflineAudioContext", function OfflineAudioContext() {});
    const outputBlob = new Blob([new Uint8Array([1, 2, 3])], { type: "audio/wav" });
    const fromBlob = new Blob([new Uint8Array([4])], { type: "audio/mp3" });
    const toBlob = new Blob([new Uint8Array([5])], { type: "audio/mp3" });
    mocks.resolveAudioSourceBlob
      .mockResolvedValueOnce({ blob: fromBlob, sourceLabel: "from.mp3", inferredFormat: "mp3" })
      .mockResolvedValueOnce({ blob: toBlob, sourceLabel: "to.mp3", inferredFormat: "mp3" });
    mocks.renderCrossfadePreview.mockImplementation(async ({ onProgress }) => {
      onProgress?.(55);
      return outputBlob;
    });

    const useCrossfadeStore = await seedPendingCrossfadeTask();
    const { container, root } = await renderMixer();

    await act(async () => clickButton(findButton(container, "过渡片段")));
    await act(async () => clickButton(findButton(container, "开始做")));

    expect(mocks.resolveAudioSourceBlob).toHaveBeenCalledWith(songs[0]);
    expect(mocks.resolveAudioSourceBlob).toHaveBeenCalledWith(songs[1]);
    expect(mocks.renderCrossfadePreview).toHaveBeenCalledWith(
      expect.objectContaining({
        fromBlob,
        toBlob,
        durationSeconds: 5,
        curveType: "s-curve",
      })
    );
    const task = useCrossfadeStore.getState().queue[0];
    expect(task.status).toBe("completed");
    expect(task.progress).toBe(100);
    expect(task.outputBlob).toBe(outputBlob);
    expect(useCrossfadeStore.getState().totalProcessed).toBe(1);

    await act(async () => root.unmount());
  });

  it("renders a bounded DOM window for a 500-song BPM list", async () => {
    songs = makeSongs(500);
    const { container, root } = await renderMixer();

    const rows = container.querySelectorAll("[data-pick-index]");
    // 256px / 70px = 4 viewport rows + 5 overscan; the other ~491 rows stay unmounted.
    expect(rows).toHaveLength(9);
    expect(rows.length).toBeLessThan(100);
    expect(container.textContent).toContain("Track 0");
    expect(container.textContent).not.toContain("Track 400");

    await act(async () => root.unmount());
  });

  it("renders the correct rows after scrolling the BPM list to the end", async () => {
    songs = makeSongs(500);
    const { container, root } = await renderMixer();

    const list = container.querySelector<HTMLElement>("[data-virtual-list]");
    expect(list).not.toBeNull();
    list!.scrollTop = 499 * CROSSFADE_SONG_ROW_HEIGHT;
    await act(async () => {
      list!.dispatchEvent(new Event("scroll", { bubbles: true }));
    });

    expect(container.textContent).toContain("Track 499");
    expect(container.textContent).not.toContain("Track 0");
    const indices = Array.from(container.querySelectorAll("[data-pick-index]")).map((el) =>
      Number(el.getAttribute("data-pick-index"))
    );
    expect(indices).toContain(499);
    expect(Math.min(...indices)).toBeGreaterThan(480);

    await act(async () => root.unmount());
  });

  it("selects the clicked row at its original index and keeps select-all working", async () => {
    songs = makeSongs(500);
    const { container, root } = await renderMixer();

    const row = container.querySelector('[data-pick-index="7"]');
    expect(row).not.toBeNull();
    await act(async () => {
      row?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(container.textContent).toMatch(/已选 1 首/);
    expect(container.querySelector('[data-pick-index="7"]')?.getAttribute("aria-checked")).toBe(
      "true"
    );

    const selectAll = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent?.trim() === "全选"
    );
    expect(selectAll).toBeDefined();
    await act(async () => {
      selectAll?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(container.textContent).toMatch(/已选 500 首/);

    await act(async () => root.unmount());
  });

  it("moves the tempo tolerance the way the slider says", async () => {
    const { useCrossfadeStore } = await import("@/store/crossfadeStore");
    const { container, root } = await renderMixer();
    await act(async () => clickButton(findButton(container, "怎么过渡")));

    const slider = container.querySelector<HTMLInputElement>('input[aria-label="节拍可以差"]')!;
    expect(slider.value).toBe("10");
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(slider, "25");
      slider.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(useCrossfadeStore.getState().settings.minBPMDiff).toBe(25);

    await act(async () => root.unmount());
  });

  it("ignores legacy BPM entries that were never measured by a detector", async () => {
    const { useCrossfadeStore } = await import("@/store/crossfadeStore");
    useCrossfadeStore.setState((state) => ({
      bpmDatabase: [
        ...state.bpmDatabase,
        { songId: "from-song", bpm: 137, confidence: 0.9, timestamp: Date.now() },
      ],
    }));
    const { container, root } = await renderMixer();

    expect(container.textContent).not.toContain("137");
    expect(container.textContent).toContain("没测过");
    expect(container.textContent).toContain("测过 0 首");
    const analyze = solid(container, "测节拍");
    expect(analyze?.hasAttribute("disabled")).toBe(true);

    await act(async () => root.unmount());
  });

  it("analyzes selected songs via real BPM detector and surfaces low-confidence results", async () => {
    vi.stubGlobal("OfflineAudioContext", function OfflineAudioContext() {});
    const blobA = new Blob([new Uint8Array([1, 2])], { type: "audio/mp3" });
    const blobB = new Blob([new Uint8Array([3, 4])], { type: "audio/mp3" });
    mocks.resolveAudioSourceBlob
      .mockResolvedValueOnce({ blob: blobA, sourceLabel: "a.mp3", inferredFormat: "mp3" })
      .mockResolvedValueOnce({ blob: blobB, sourceLabel: "b.mp3", inferredFormat: "mp3" });
    mocks.detectBPMFromBlob
      .mockResolvedValueOnce({ bpm: 124.5, confidence: 0.86, detector: "onset-autocorr-v1" })
      .mockResolvedValueOnce({ bpm: 92.0, confidence: 0.18, detector: "onset-autocorr-v1" });

    const { container, root } = await renderMixer();

    const selectAll = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent?.trim() === "全选"
    );
    await act(async () => clickButton(selectAll));

    const analyze = solid(container, "测节拍");
    expect(analyze?.hasAttribute("disabled")).toBe(false);

    await act(async () => clickButton(analyze));

    expect(mocks.resolveAudioSourceBlob).toHaveBeenCalledTimes(2);
    expect(mocks.detectBPMFromBlob).toHaveBeenCalledWith(blobA);
    expect(mocks.detectBPMFromBlob).toHaveBeenCalledWith(blobB);
    expect(container.textContent).toContain("124.5");
    expect(container.textContent).toContain("92.0");
    expect(container.textContent).toContain("可能不准");
    expect(container.textContent).toContain("测过 2 首");
    expect(container.textContent).toContain("测好了 2 首，其中 1 首可能不准");

    await act(async () => root.unmount());
  });

  it("handles missing or unreadable audio gracefully during BPM analysis", async () => {
    vi.stubGlobal("OfflineAudioContext", function OfflineAudioContext() {});
    mocks.resolveAudioSourceBlob.mockRejectedValueOnce(new Error("No audio source available"));

    const { container, root } = await renderMixer();

    const firstRow = container.querySelector('[data-pick-index="0"]');
    await act(async () => {
      firstRow?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    const analyze = solid(container, "测节拍");
    await act(async () => clickButton(analyze));

    expect(container.textContent).toContain("没测成（No audio source available）");
    expect(container.textContent).toContain("测过 0 首");

    await act(async () => root.unmount());
  });
});
