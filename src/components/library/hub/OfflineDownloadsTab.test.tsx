import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useOfflineDownloadStore, type DownloadTask } from "@/store/useOfflineDownloadStore";
import { OfflineDownloadsTab } from "./OfflineDownloadsTab";

const task = (id: string, status: DownloadTask["status"], error?: string): DownloadTask => ({
  id,
  song: { id, title: id, artist: "甲", duration: 200, source: "qq" },
  status,
  progress: 40,
  downloadedBytes: 0,
  totalBytes: 0,
  speed: 0,
  speedFormatted: "1 MB/s",
  quality: "lossless",
  addedAt: 1,
  error,
});
const record = (songId: string, isPinned: boolean) => ({
  id: songId,
  songId,
  title: songId,
  artist: "甲",
  album: "",
  duration: 200,
  source: "qq",
  quality: "lossless",
  mimeType: "audio/mpeg",
  fileData: new TextEncoder().encode("ID3 0123456789").buffer as ArrayBuffer,
  fileSize: 8_000_000,
  downloadedAt: 1,
  lastPlayedAt: 1,
  isPinned,
});

let container: HTMLDivElement;
let root: Root;
const deleteOfflineSong = vi.fn(async (_id: string) => undefined);
const clearAllOffline = vi.fn(async () => undefined);
const button = (text: string) =>
  [...container.querySelectorAll("button")].find((b) => b.textContent === text);

beforeEach(async () => {
  vi.clearAllMocks();
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  useOfflineDownloadStore.setState({
    tasks: {
      go: task("go", "downloading"),
      bad: task("bad", "error", "对方不给下载（403），过一会儿再试"),
      ok: task("ok", "completed"),
    },
    offlineRecords: [record("留", true), record("删", false)],
    offlineSongIds: new Set(["留", "删"]),
    loadOfflineRecords: async () => undefined,
    deleteOfflineSong,
    clearAllOffline,
  });
  await act(async () => root.render(<OfflineDownloadsTab />));
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("离线下载", () => {
  it("写着每首到哪了、为什么没下成；要的是无损、给的是 MP3 就写 MP3", () => {
    const text = container.textContent;
    expect(text).toContain("还有 2 首没下完");
    expect(text).toContain("40%，1 MB/s");
    expect(text).toContain("没下成：对方不给下载（403）");
    expect(text).toContain("MP3 320 kbps");
    expect(text).not.toContain("FLAC");
  });

  it("清空前先问，标了「清空时留着」的不删", async () => {
    act(() => button("清空下载的歌")!.click());
    expect(container.textContent).toContain("标了「清空时留着」的 1 首不动");
    expect(deleteOfflineSong).not.toHaveBeenCalled();
    await act(async () => button("删掉 1 首")!.click());
    expect(deleteOfflineSong.mock.calls).toEqual([["删"]]);
    expect(clearAllOffline).not.toHaveBeenCalled();
  });
});
