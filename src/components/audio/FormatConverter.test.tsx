import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Song } from "@/types/song";

const song = (id: string, title: string): Song => ({
  id,
  title,
  artist: "林",
  duration: 100,
  source: "local",
  audioUrl: `stored://${id}`,
  format: "wav",
  fileSize: 17_640_000,
});
const mocks = vi.hoisted(() => ({
  songs: [] as unknown[],
  convert: vi.fn(),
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
vi.mock("@/lib/audio/processingCapabilities", () => ({
  detect: () => ({}),
  canExportConvertedAudio: () => true,
}));
vi.mock("@/lib/audio/audioSource", () => ({
  resolveAudioSourceBlob: async () => ({ blob: new Blob(["x"]), inferredFormat: "wav" }),
}));
vi.mock("@/lib/audio/formatConversionWorker", () => ({
  runFormatConversionWorkerTask: mocks.convert,
}));
vi.mock("@/lib/audio/workerPool", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/audio/workerPool")>()),
  createAudioWorkerPool: () => ({ terminateAll: mocks.terminateAll }),
}));

import FormatConverter from "./FormatConverter";
import { useFormatConversionStore } from "@/store/formatConversionStore";

describe("FormatConverter", () => {
  let container: HTMLDivElement;
  let root: Root;
  const button = (name: string) =>
    [...container.querySelectorAll("button")].find(
      (item) => item.textContent === name || item.getAttribute("aria-label") === name
    );
  const click = (name: string) =>
    act(async () => {
      button(name)!.click();
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  const statuses = () => useFormatConversionStore.getState().tasks.map((task) => task.status);
  const stage = () => container.querySelector("[data-tool-stage]")!.textContent;

  beforeEach(async () => {
    mocks.songs = [song("a", "甲"), song("b", "乙"), song("c", "丙")];
    mocks.convert.mockReset().mockResolvedValue(new Blob(["mp3"], { type: "audio/mpeg" }));
    useFormatConversionStore.setState(useFormatConversionStore.getInitialState(), true);
    container = document.body.appendChild(document.createElement("div"));
    root = createRoot(container);
    await act(async () => root.render(<FormatConverter isOpen onClose={() => undefined} />));
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("says how much smaller the files get before anything is converted", async () => {
    await click("全选");
    expect(stage()).toContain("WAV 变 MP3");
    expect(stage()).toContain("大约小 77%");
    await click("WAV");
    expect(stage()).toContain("大小差不多");
  });

  it("stops one song and goes on with the rest", async () => {
    mocks.convert.mockImplementationOnce(({ onProgress }) => {
      onProgress(40);
      return new Promise(() => undefined);
    });
    await click("全选");
    await click("加入转换列表");
    await click("开始转换");
    expect(statuses()).toEqual(["converting", "pending", "pending"]);
    expect(container.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe(
      "40"
    );

    await click("停下 甲");
    expect(statuses()).toEqual(["pending", "completed", "completed"]);
    expect(mocks.terminateAll).toHaveBeenCalled();
    expect(useFormatConversionStore.getState().totalFailed).toBe(0);
  });

  it("does not convert a song that was removed while waiting", async () => {
    let finish: (blob: Blob) => void = () => undefined;
    mocks.convert.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    await click("全选");
    await click("加入转换列表");
    await click("开始转换");
    await click("移除 乙");
    await act(async () => {
      finish(new Blob(["x"]));
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
    expect(statuses()).toEqual(["completed", "completed"]);
    expect(mocks.convert).toHaveBeenCalledTimes(2);
  });

  it("shows why a song failed and lets it be tried again", async () => {
    mocks.convert.mockRejectedValueOnce(new Error("文件坏了"));
    await click("全选");
    await click("加入转换列表");
    await click("开始转换");
    expect(container.textContent).toContain("文件坏了");
    await click("重试 甲");
    await click("开始转换");
    expect(statuses()).toEqual(["completed", "completed", "completed"]);
  });
});
