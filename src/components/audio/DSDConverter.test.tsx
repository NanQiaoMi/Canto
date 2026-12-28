import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RunTrackCuttingInput } from "@/lib/audio/trackCutting";
import type { Song } from "@/types/song";

const librarySong: Song = {
  id: "dsd-song",
  title: "Native DSD",
  artist: "Test Artist",
  album: "Source Album",
  duration: 180,
  source: "local",
  audioUrl: "stored://dsd-song",
  format: "DSD128",
};

const mocks = vi.hoisted(() => ({
  songs: [] as unknown[],
  reportUsage: vi.fn(),
  resolveDSDSourceBlob: vi.fn(),
  run: vi.fn(),
  terminateAll: vi.fn(),
}));

vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  motion: { div: "div" },
}));

vi.mock("@/store/playlistStore", () => ({
  usePlaylistStore: (selector: (state: { songs: unknown[] }) => unknown) =>
    selector({ songs: mocks.songs }),
}));

vi.mock("@/store/statsAchievementsStore", () => ({
  useStatsAchievementsStore: (
    selector: (state: { reportProToolsUsage: typeof mocks.reportUsage }) => unknown
  ) => selector({ reportProToolsUsage: mocks.reportUsage }),
}));

vi.mock("@/lib/audio/dsdSource", () => ({ resolveDSDSourceBlob: mocks.resolveDSDSourceBlob }));

vi.mock("@/lib/audio/trackCutting", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/audio/trackCutting")>()),
  runTrackCuttingWorkerTask: mocks.run,
}));

vi.mock("@/lib/audio/workerPool", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/audio/workerPool")>()),
  createAudioWorkerPool: () => ({ terminateAll: mocks.terminateAll }),
}));

import DSDConverter from "./DSDConverter";
import { useDSDProcessingStore } from "@/store/dsdProcessingStore";

function dsfFile(name: string, sampleRate = 2822400, missingBytes = 0): File {
  const bytes = new Uint8Array(92);
  const text = new TextEncoder();
  bytes.set(text.encode("DSD "), 0);
  bytes.set(text.encode("fmt "), 28);
  const view = new DataView(bytes.buffer);
  view.setUint32(56, sampleRate, true);
  view.setBigUint64(84, BigInt(12 + missingBytes), true);
  return new File([bytes], name);
}

describe("DSDConverter", () => {
  let container: HTMLDivElement;
  let root: Root;

  const render = (isOpen: boolean) =>
    act(async () => root.render(<DSDConverter isOpen={isOpen} onClose={() => undefined} />));
  const button = (text: string) =>
    [...container.querySelectorAll("button")].find((item) => item.textContent?.includes(text));
  const click = (text: string) => act(async () => button(text)!.click());
  const pick = async (...files: File[]) => {
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, "files", { value: files, configurable: true });
    await act(async () => {
      input.dispatchEvent(new Event("change", { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
  };
  const tasks = () => useDSDProcessingStore.getState().tasks;

  beforeEach(async () => {
    mocks.songs = [];
    mocks.reportUsage.mockReset();
    mocks.terminateAll.mockReset();
    mocks.resolveDSDSourceBlob.mockReset();
    mocks.run.mockReset().mockImplementation(async (input: RunTrackCuttingInput) => {
      input.onTrackCutting(1, 42);
      input.onTrackCompleted(1, new Blob(["wav"], { type: "audio/wav" }));
    });
    useDSDProcessingStore.setState(useDSDProcessingStore.getInitialState(), true);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await render(true);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("converts a picked file with the chosen settings", async () => {
    const file = dsfFile("月光.dsf", 5644800);
    useDSDProcessingStore.getState().setSettings({ targetSampleRate: 176400, dithering: false });
    await pick(file);
    expect(tasks()).toMatchObject([{ songTitle: "月光", sourceRate: "dsd128", status: "pending" }]);

    await click("开始转换");

    expect(mocks.run.mock.calls[0][0].request).toMatchObject({
      file,
      sourceFormat: "dsf",
      format: "wav",
      dsdSampleRate: 176400,
      dither: false,
      keepSourceTags: true,
      tracks: [{ startTime: 0, duration: 0 }],
    });
    expect(tasks()[0]).toMatchObject({ status: "completed", progress: 42 });
    expect(tasks()[0].outputBlob?.type).toBe("audio/wav");
    expect(useDSDProcessingStore.getState().totalProcessed).toBe(1);
    expect(mocks.reportUsage).toHaveBeenCalledWith("dsd_conv");
    expect(mocks.terminateAll).toHaveBeenCalled();
  });

  it("skips files that are not DSD and says which ones", async () => {
    await pick(new File(["not dsd"], "fake.dsf"), dsfFile("real.dsf"));
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("fake.dsf");
    expect(tasks().map((task) => task.songTitle)).toEqual(["real"]);
  });

  it("shows why a file failed and goes on with the next one", async () => {
    mocks.run.mockImplementationOnce(async (input: RunTrackCuttingInput) =>
      input.onTrackError(1, "音频可能不完整")
    );
    await pick(dsfFile("bad.dsf"), dsfFile("good.dsf"));
    await click("开始转换");

    expect(tasks().map((task) => task.status)).toEqual(["error", "completed"]);
    expect(container.textContent).toContain("音频可能不完整");
    expect(useDSDProcessingStore.getState().totalFailed).toBe(1);
  });

  it("refuses a file that is shorter than its header says", async () => {
    await pick(dsfFile("half.dsf", 2822400, 4096));
    await click("开始转换");
    expect(tasks()[0]).toMatchObject({ status: "error", error: "文件不完整，可能没有下载完" });
    expect(mocks.run).not.toHaveBeenCalled();
  });

  it("keeps an interrupted file in the queue so it can be converted after reopening", async () => {
    let abort: (reason: Error) => void = () => undefined;
    mocks.run.mockImplementationOnce(
      () => new Promise((_resolve, reject) => (abort = reject as typeof abort))
    );
    mocks.terminateAll.mockImplementation(() => abort(new Error("terminated")));
    await pick(dsfFile("long.dsf"));
    await click("开始转换");
    expect(tasks()[0].status).toBe("converting");
    expect(button("正在转换")?.disabled).toBe(true);

    await render(false);
    expect(tasks()[0]).toMatchObject({ status: "pending", progress: 0 });
    expect(useDSDProcessingStore.getState().totalFailed).toBe(0);

    await render(true);
    await click("开始转换");
    expect(tasks()[0].status).toBe("completed");
  });

  it("still converts DSD songs that are already in the library", async () => {
    mocks.songs = [librarySong];
    const blob = new Blob(["dsd"]);
    mocks.resolveDSDSourceBlob.mockResolvedValue({ blob, sourceLabel: "demo.dff" });
    await render(true);
    await click("全选");
    await click("加入转换列表");
    await click("开始转换");

    expect(mocks.resolveDSDSourceBlob).toHaveBeenCalledWith(
      expect.objectContaining({ id: "dsd-song", audioUrl: "stored://dsd-song" })
    );
    expect(mocks.run.mock.calls[0][0].request).toMatchObject({ file: blob, sourceFormat: "dff" });
    expect(tasks()[0]).toMatchObject({ sourceRate: "dsd128", status: "completed" });
  });
});
