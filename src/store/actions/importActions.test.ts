import { beforeEach, describe, expect, it, vi } from "vitest";
import { usePlaylistStore } from "@/store/playlistStore";
import { useToastStore } from "@/store/toastStore";
import { clearImport, importRun, startImport, stopImport, watchImport } from "./importActions";

const saveMusicFile = vi.hoisted(() => vi.fn());
vi.mock("@/services/localMusicStorage", () => ({ saveMusicFile }));
vi.mock("@/services/pendingRemovals", () => ({ readLibraryInfos: async () => [] }));
vi.mock("@/utils/audioDuration", () => ({ readAudioDuration: async () => 120 }));
vi.mock("jsmediatags", () => ({
  default: { read: (_: File, { onError }: { onError: () => void }) => onError() },
}));

const file = (name: string) => new File([name], name);
const files = ["甲 - 一.mp3", "甲 - 二 - 现场.mp3", "三.mp3"].map(file);
const messages = () => useToastStore.getState().toasts.map(({ message }) => message);

beforeEach(() => {
  clearImport();
  saveMusicFile.mockReset().mockResolvedValue(undefined);
  usePlaylistStore.setState({ songs: [], filteredSongs: [], recentPlayed: [] });
  useToastStore.setState({ toasts: [] });
});

describe("导入音乐", () => {
  it("没写标签的按文件名拆；歌名里的第二个横线留着", async () => {
    await startImport(files);
    expect(saveMusicFile.mock.calls.map(([{ artist, title }]) => `${artist}/${title}`)).toEqual([
      "甲/一",
      "甲/二 - 现场",
      "未知艺术家/三",
    ]);
  });

  it("不在导入页时，导完说一句；正看着就不用说", async () => {
    await startImport(files);
    expect(messages()).toEqual(["导入了 3 首"]);
    useToastStore.setState({ toasts: [] });
    const leave = watchImport();
    await startImport([file("四.mp3")]);
    leave();
    expect(messages()).toEqual([]);
  });

  it("停下时手上这首存完，后面的不导；存好的留着", async () => {
    saveMusicFile.mockImplementationOnce(async () => stopImport());
    await startImport(files);
    expect(importRun.get()).toMatchObject({ total: 3, done: 1, end: { isStopped: true } });
    expect(usePlaylistStore.getState().songs).toHaveLength(1);
  });

  it("导到一半再加一批，不会打断，说等一下", async () => {
    const first = startImport(files);
    await startImport([file("五.mp3")]);
    expect(messages()[0]).toContain("上一批还没导完");
    await first;
    expect(saveMusicFile).toHaveBeenCalledTimes(3);
  });

  it("没存进去的留着，能再试一次", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    saveMusicFile.mockRejectedValueOnce(new Error("满了"));
    await startImport(files);
    const { failed } = importRun.get()!.end!;
    expect(failed.map(({ name }) => name)).toEqual(["甲 - 一.mp3"]);
    await startImport(failed);
    expect(importRun.get()!.end!.summary).toMatchObject({ succeeded: 1, failed: 0 });
    expect(usePlaylistStore.getState().songs).toHaveLength(3);
  });
});
