import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useLibraryHealthStore } from "@/store/libraryHealthStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useToastStore } from "@/store/toastStore";
import type { Song } from "@/types/song";
import { ignoreIssues, watchLibrary } from "./libraryHealthActions";
import { wantedPlace } from "./storageActions";

const song = (id: string, change: Partial<Song> = {}): Song => ({
  id,
  title: id,
  artist: "甲",
  duration: 200,
  source: "local",
  audioUrl: `stored://${id}`,
  cover: "data:image/png;base64,a",
  lyrics: "[00:01.00]词",
  ...change,
});
const messages = () => useToastStore.getState().toasts.map(({ message }) => message);
const setSongs = (songs: Song[]) => {
  usePlaylistStore.setState({ songs, libraryLoadStatus: "ready" });
  vi.advanceTimersByTime(4000);
};
let stop: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("requestIdleCallback", undefined);
  delete (window as Partial<Window>).requestIdleCallback;
  useToastStore.setState({ toasts: [] });
  useLibraryHealthStore.setState({ autoScan: true, ignoredIssueIds: [] });
  usePlaylistStore.setState({ songs: [], libraryLoadStatus: "loading" });
  stop = watchLibrary();
});
afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("曲库有变化时自动看一遍", () => {
  it("打开时原来就有的问题不说，新来的才说，说过一次不再说", () => {
    setSongs([song("旧", { cover: "" })]);
    expect(messages()).toEqual([]);
    setSongs([song("旧", { cover: "" }), song("新", { cover: "" }), song("坏", { duration: 0 })]);
    expect(messages()).toEqual(["曲库里新发现 1 首时长不对、1 首没有封面"]);
    useToastStore.getState().toasts[0].action?.run();
    expect(wantedPlace.get()).toBe("gaps");
    useToastStore.setState({ toasts: [] });
    setSongs([song("新", { cover: "" }), song("坏", { duration: 0 }), song("好")]);
    expect(messages()).toEqual([]);
  });

  it("没有歌词的不吵人", () => {
    setSongs([song("一")]);
    setSongs([song("一"), song("二", { lyrics: "" })]);
    expect(messages()).toEqual([]);
  });

  it("关掉就不看，再打开从那时算起", () => {
    setSongs([song("一")]);
    useLibraryHealthStore.getState().setAutoScan(false);
    setSongs([song("一"), song("二", { cover: "" })]);
    expect(messages()).toEqual([]);
    useLibraryHealthStore.getState().setAutoScan(true);
    vi.advanceTimersByTime(4000);
    expect(messages()).toEqual([]);
    setSongs([song("一"), song("二", { cover: "" }), song("三", { cover: "" })]);
    expect(messages()).toEqual(["曲库里新发现 1 首没有封面"]);
  });

  it("撤销「不用管」时，原来就标过的留着", () => {
    useLibraryHealthStore.setState({ ignoredIssueIds: ["a"] });
    ignoreIssues(["a", "b"], "不再列出");
    expect(useLibraryHealthStore.getState().ignoredIssueIds).toEqual(["a", "b"]);
    useToastStore.getState().toasts.at(-1)?.action?.run();
    expect(useLibraryHealthStore.getState().ignoredIssueIds).toEqual(["a"]);
  });
});
